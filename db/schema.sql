CREATE TABLE IF NOT EXISTS round1_games (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  public_id    CHAR(32)    NOT NULL UNIQUE,
  scoring_version VARCHAR(32) NULL,
  session_id   CHAR(36) NULL,
  started_at   DATETIME(3) NOT NULL,
  finished_at  DATETIME(3) NULL,
  ball_points  TINYINT     NULL,
  split_points TINYINT     NULL,
  score        TINYINT     NULL,
  duration_ms  INT         NULL,
  INDEX rank_idx (score DESC, duration_ms ASC)
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS round1_attempts (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  game_id      INT           NOT NULL,
  stage        ENUM('ball_size','split') NOT NULL,
  attempt_no   TINYINT       NOT NULL,
  problem_code VARCHAR(16)   NOT NULL,
  answer       DECIMAL(8,3)  NOT NULL,
  correct      BOOLEAN       NOT NULL,
  outcome      VARCHAR(16)   NULL,
  created_at   DATETIME(3)   NOT NULL,
  FOREIGN KEY (game_id) REFERENCES round1_games(id)
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS round2_rankings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nickname VARCHAR(12) NOT NULL,
  score DECIMAL(2,1) UNSIGNED NOT NULL,
  completion_time_seconds INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT score_range CHECK (score BETWEEN 0 AND 3),
  CONSTRAINT completion_time_range CHECK (completion_time_seconds BETWEEN 0 AND 36000),
  INDEX rankings_score_time_idx (score DESC, completion_time_seconds ASC, created_at ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;




CREATE TABLE IF NOT EXISTS round3_game_results (
    id INT NOT NULL AUTO_INCREMENT,
    submission_id VARCHAR(36) NOT NULL,
    nickname VARCHAR(20) NOT NULL,
    points INT NOT NULL,
    goals INT NOT NULL,
    grade VARCHAR(5) NOT NULL,
    shots JSON NOT NULL,
    randomized BOOLEAN NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_submission_id (submission_id),
    CONSTRAINT ck_points CHECK (points BETWEEN 0 AND 1050),
    CONSTRAINT ck_goals CHECK (goals BETWEEN 0 AND 3),
    INDEX ix_ranking (points DESC, goals DESC, created_at ASC, id ASC),
    INDEX ix_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE OR REPLACE VIEW round3_leaderboard AS
SELECT ROW_NUMBER() OVER (ORDER BY points DESC, goals DESC, created_at ASC, id ASC) AS `rank`,
       id, nickname, points, goals, grade, created_at
FROM round3_game_results;

CREATE TABLE IF NOT EXISTS round2_verified (
  id CHAR(36) PRIMARY KEY,
  problems JSON NOT NULL,
  answers JSON NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  record_id BIGINT NULL,
  obstacle_mode BOOLEAN NOT NULL DEFAULT FALSE,
  session_id CHAR(36) NULL
);

CREATE TABLE IF NOT EXISTS round3_game_starts (
  submission_id VARCHAR(36) PRIMARY KEY,
  session_id CHAR(36) NOT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS game_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  session_id CHAR(36) NULL,
  visitor_id CHAR(36) NULL,
  round_no TINYINT NOT NULL DEFAULT 0,
  type VARCHAR(32) NOT NULL,
  client_ms INT UNSIGNED NOT NULL,
  payload JSON NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX session_idx (session_id, id),
  INDEX type_idx (type, created_at)
);

CREATE TABLE IF NOT EXISTS game_sessions (
  id CHAR(36) PRIMARY KEY,
  next_round TINYINT NOT NULL DEFAULT 1,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  CHECK (next_round BETWEEN 1 AND 4)
);
CREATE TABLE IF NOT EXISTS session_results (
  session_id CHAR(36) NOT NULL,
  round_no TINYINT NOT NULL,
  record_id BIGINT NOT NULL,
  score INT NOT NULL,
  PRIMARY KEY (session_id, round_no),
  UNIQUE KEY unique_round_record (round_no, record_id),
  FOREIGN KEY (session_id) REFERENCES game_sessions(id),
  CHECK (round_no BETWEEN 1 AND 3)
);
