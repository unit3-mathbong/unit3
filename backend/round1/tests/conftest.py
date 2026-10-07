import os
import re
from pathlib import Path

import pytest

pymysql = pytest.importorskip("pymysql")

import db  # noqa: E402 (pymysql이 없으면 import db 자체가 실패하므로 위 skip 뒤에 둔다)

SCHEMA = Path(__file__).resolve().parents[2] / "db" / "schema.sql"
TEST_DATABASE = "sm_test"


def _connect(database: str | None, *, user: str | None = None, password: str | None = None):
    return pymysql.connect(
        host=os.environ["MYSQL_HOST"],
        port=int(os.environ["MYSQL_PORT"]),
        user=user or os.environ["MYSQL_USER"],
        password=os.environ["MYSQL_PASSWORD"] if password is None else password,
        database=database,
        autocommit=True,
        charset="utf8mb4",
    )


@pytest.fixture
def mysql(monkeypatch):
    """테스트용 DB를 비우고 db 모듈이 그 DB를 보도록 환경변수를 바꾼다.

    DB 접속 환경변수가 없으면(예: .env를 안 싣고 pytest를 돌린 경우) 접속을
    시도하지 않고 곧장 skip한다 — 안 그러면 기본값(127.0.0.1:3306, 빈 비밀번호)으로
    이 머신의 무관한 MySQL에 root로 붙어 테스트 DB를 만들어버릴 수 있다.
    """
    missing = [name for name in db.REQUIRED_ENV if not os.environ.get(name)]
    if missing:
        pytest.skip(f"DB 접속 환경변수가 없어 건너뜀: {', '.join(missing)}")

    app_user = os.environ["MYSQL_USER"]
    # GRANT 문은 자리표시자를 못 써서 f-string으로 삽입한다. MYSQL_USER는 환경변수라
    # SQL 식별자로 안전한 문자만 있는지 확인하고 쓴다.
    if not re.fullmatch(r"[A-Za-z0-9_]+", app_user):
        pytest.fail(f"MYSQL_USER에 SQL 식별자로 쓸 수 없는 문자가 있습니다: {app_user!r}")

    try:
        # ponytail: mysql 공식 이미지는 MYSQL_USER에게 MYSQL_DATABASE 하나에만 권한을 준다.
        # 테스트 DB는 그 밖이라 root로 만들고 앱 사용자에게 권한을 내려준다.
        root = _connect(
            None, user="root", password=os.environ.get("MYSQL_ROOT_PASSWORD", "")
        )
    except Exception as error:  # MySQL 미기동
        pytest.skip(f"MySQL 없음: {error}")

    with root.cursor() as cursor:
        cursor.execute(f"CREATE DATABASE IF NOT EXISTS {TEST_DATABASE} CHARACTER SET utf8mb4")
        cursor.execute(f"GRANT ALL PRIVILEGES ON `{TEST_DATABASE}`.* TO {app_user}@'%'")
        cursor.execute("FLUSH PRIVILEGES")
    root.close()

    connection = _connect(TEST_DATABASE)
    with connection.cursor() as cursor:
        cursor.execute("SET FOREIGN_KEY_CHECKS = 0")
        cursor.execute("DROP TABLE IF EXISTS attempts")
        cursor.execute("DROP TABLE IF EXISTS games")
        cursor.execute("SET FOREIGN_KEY_CHECKS = 1")
        for statement in SCHEMA.read_text().split(";"):
            if statement.strip():
                cursor.execute(statement)
    connection.close()

    monkeypatch.setenv("MYSQL_DATABASE", TEST_DATABASE)
    yield
