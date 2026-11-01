from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings

if not settings.database_url and not settings.mysql_password:
    raise RuntimeError("Set MYSQL_PASSWORD or DATABASE_URL before starting the API")
# URL.create safely handles passwords containing @, :, / or other URL characters.
database_url = settings.database_url or URL.create(
    "mysql+pymysql", username=settings.mysql_user, password=settings.mysql_password,
    host=settings.mysql_host, port=settings.mysql_port, database=settings.mysql_database,
)
engine = create_engine(database_url, pool_pre_ping=True, pool_recycle=1800)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as session:
        yield session
