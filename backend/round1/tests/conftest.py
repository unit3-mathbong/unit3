import os
from pathlib import Path
from uuid import uuid4

import pytest

SCHEMA = Path(__file__).resolve().parents[3] / "db" / "schema.sql"


@pytest.fixture
def mysql(monkeypatch):
    """Use explicit test credentials and only a newly created disposable DB.

    ROUND1_TEST_MYSQL_* credentials must have CREATE/DROP DATABASE privileges.
    Deployment MYSQL_* settings and .env files are never used for provisioning.
    """
    keys = ("HOST", "PORT", "USER", "PASSWORD")
    missing = [key for key in keys if not os.environ.get(f"ROUND1_TEST_MYSQL_{key}")]
    if missing:
        pytest.skip("Isolated MySQL requires ROUND1_TEST_MYSQL_" + ", ".join(missing))
    import pymysql

    settings = {key.lower(): os.environ[f"ROUND1_TEST_MYSQL_{key}"] for key in keys}
    database = "round1_test_" + uuid4().hex
    connection = pymysql.connect(
        host=settings["host"], port=int(settings["port"]),
        user=settings["user"], password=settings["password"],
        autocommit=True, charset="utf8mb4",
    )
    created = False
    try:
        with connection.cursor() as cursor:
            # No IF NOT EXISTS: never adopt or delete a pre-existing database.
            cursor.execute(f"CREATE DATABASE `{database}` CHARACTER SET utf8mb4")
            created = True
            cursor.execute(f"USE `{database}`")
            statements = [statement.strip() for statement in SCHEMA.read_text().split(";")
                          if statement.strip().startswith("CREATE TABLE IF NOT EXISTS round1_")]
            assert len(statements) == 2
            for statement in statements:
                cursor.execute(statement)
        for key in keys:
            monkeypatch.setenv(f"MYSQL_{key}", str(settings[key.lower()]))
        monkeypatch.setenv("MYSQL_DATABASE", database)
        yield
    finally:
        try:
            if created:
                with connection.cursor() as cursor:
                    cursor.execute(f"DROP DATABASE `{database}`")
        finally:
            connection.close()
