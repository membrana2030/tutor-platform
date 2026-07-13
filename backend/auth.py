import hashlib
import os
from datetime import datetime, timedelta
from pathlib import Path

import bcrypt
from dotenv import load_dotenv
from jose import JWTError, jwt
from typing import Optional
import secrets
import string

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

# JWT settings
SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-insecure-key")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7 days

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify password against bcrypt hash (legacy SHA256 hashes still accepted)"""
    if hashed_password.startswith("$2"):
        return bcrypt.checkpw(plain_password.encode(), hashed_password.encode())
    # Legacy unsalted SHA256 (users created before bcrypt migration)
    return hashlib.sha256(plain_password.encode()).hexdigest() == hashed_password

def is_legacy_hash(hashed_password: str) -> bool:
    return not hashed_password.startswith("$2")

def get_password_hash(password: str) -> str:
    """Hash a password using bcrypt"""
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """Create JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def decode_access_token(token: str):
    """Decode JWT access token"""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        return None

def generate_invite_code(length: int = 8) -> str:
    """Generate random invite code for tutors"""
    characters = string.ascii_uppercase + string.digits
    return ''.join(secrets.choice(characters) for _ in range(length))
