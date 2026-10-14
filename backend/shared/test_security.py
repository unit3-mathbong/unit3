import pytest
from fastapi import HTTPException
from analytics import authorize


def test_admin_auth_fails_closed(monkeypatch):
    monkeypatch.delenv('ADMIN_TOKEN', raising=False)
    with pytest.raises(HTTPException) as error:
        authorize('Bearer anything')
    assert error.value.status_code == 503


def test_admin_auth_accepts_only_exact_token(monkeypatch):
    monkeypatch.setenv('ADMIN_TOKEN', 'test-secret')
    authorize('Bearer test-secret')
    for value in ('', 'Bearer wrong', 'Bearer test-secret ', 'Bearer 잘못된키'):
        with pytest.raises(HTTPException) as error:
            authorize(value)
        assert error.value.status_code == 401
