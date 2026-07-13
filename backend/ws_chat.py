from fastapi import APIRouter, WebSocket, WebSocketDisconnect

import auth
import crud
import database
import schemas

router = APIRouter()


class ConnectionManager:
    """Tracks open chat sockets per user (a user may have several tabs)"""

    def __init__(self):
        self.connections: dict[int, list[WebSocket]] = {}

    async def connect(self, user_id: int, websocket: WebSocket):
        await websocket.accept()
        self.connections.setdefault(user_id, []).append(websocket)

    def disconnect(self, user_id: int, websocket: WebSocket):
        sockets = self.connections.get(user_id, [])
        if websocket in sockets:
            sockets.remove(websocket)
        if not sockets:
            self.connections.pop(user_id, None)

    async def send_to_user(self, user_id: int, payload: dict):
        for websocket in list(self.connections.get(user_id, [])):
            try:
                await websocket.send_json(payload)
            except Exception:
                self.disconnect(user_id, websocket)


manager = ConnectionManager()


@router.websocket("/ws/chat")
async def chat_websocket(websocket: WebSocket, token: str):
    payload = auth.decode_access_token(token)
    if not payload or payload.get("user_id") is None:
        await websocket.close(code=4401, reason="Invalid token")
        return
    user_id = payload["user_id"]

    await manager.connect(user_id, websocket)
    try:
        while True:
            data = await websocket.receive_json()
            content = (data.get("content") or "").strip()
            recipient_id = data.get("recipient_id")
            if not content or not isinstance(recipient_id, int):
                continue

            db = database.SessionLocal()
            try:
                message = crud.create_message(
                    db,
                    message=schemas.MessageCreate(
                        recipient_id=recipient_id, content=content
                    ),
                    sender_id=user_id,
                )
                out = {
                    "type": "message",
                    "id": message.id,
                    "sender_id": message.sender_id,
                    "recipient_id": message.recipient_id,
                    "content": message.content,
                    "read": message.read,
                    "created_at": message.created_at.isoformat(),
                }
            finally:
                db.close()

            # Deliver to recipient and echo back to all sender's tabs
            await manager.send_to_user(recipient_id, out)
            await manager.send_to_user(user_id, out)
    except WebSocketDisconnect:
        manager.disconnect(user_id, websocket)
