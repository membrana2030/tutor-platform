import os

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./tutor_platform.db")

engine = create_engine(
    SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def migrate_schema():
    """Add columns that exist in models but are missing in the database.

    create_all() only creates new tables and never alters existing ones,
    so the on-disk schema silently drifts when models gain columns.
    Must be called after all models are imported (so Base.metadata is full).
    """
    inspector = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            existing = {c["name"] for c in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name in existing:
                    continue
                col_type = column.type.compile(engine.dialect)
                ddl = f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {col_type}'
                if column.default is not None and column.default.is_scalar:
                    default = column.default.arg
                    if isinstance(default, bool):
                        default = int(default)
                    if isinstance(default, str):
                        default = f"'{default}'"
                    ddl += f" DEFAULT {default}"
                conn.execute(text(ddl))
                print(f"[migrate] {table.name}: added column {column.name}")
