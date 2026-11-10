from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, Index, Integer, JSON, String
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class GameResult(Base):
    __tablename__ = "round3_game_results"
    __table_args__ = (
        CheckConstraint("points >= 0 AND points <= 1050", name="ck_points"),
        CheckConstraint("goals >= 0 AND goals <= 3", name="ck_goals"),
        Index("ix_ranking", "points", "goals", "created_at", "id"),
        Index("ix_created_at", "created_at"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submission_id: Mapped[str] = mapped_column(String(36), unique=True)
    nickname: Mapped[str] = mapped_column(String(20))
    points: Mapped[int] = mapped_column(Integer)
    goals: Mapped[int] = mapped_column(Integer)
    grade: Mapped[str] = mapped_column(String(5))
    shots: Mapped[list] = mapped_column(JSON)
    randomized: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class GameStart(Base):
    __tablename__ = "round3_game_starts"
    submission_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    session_id: Mapped[str] = mapped_column(String(36))
    started_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
