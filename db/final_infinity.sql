-- USERS
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'player') NOT NULL DEFAULT 'player',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- PLAYERS
CREATE TABLE IF NOT EXISTS players (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NULL,
    display_name VARCHAR(100) NOT NULL,
    position ENUM('FW', 'MF', 'DF', 'GK') NOT NULL,
    total_goals INT DEFAULT 0,
    total_assists INT DEFAULT 0,
    matches_played INT DEFAULT 0,
    matches_won INT DEFAULT 0,
    player_code VARCHAR(50) UNIQUE NULL,
    INDEX (user_id)
) ENGINE=InnoDB;

-- TOURNAMENTS
CREATE TABLE IF NOT EXISTS tournaments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    mode ENUM('alpha', 'beta', 'chaos') NOT NULL,
    team_size INT NOT NULL DEFAULT 7,
    status ENUM('signing_up', 'active', 'completed') DEFAULT 'signing_up',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- TEAMS
CREATE TABLE IF NOT EXISTS teams (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tournament_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    INDEX (tournament_id)
) ENGINE=InnoDB;

-- TEAM ROSTER
CREATE TABLE IF NOT EXISTS team_roster (
    id INT AUTO_INCREMENT PRIMARY KEY,
    team_id INT NULL,
    tournament_id INT NOT NULL,
    player_id INT NOT NULL,
    is_sub BOOLEAN DEFAULT FALSE,
    INDEX (team_id),
    INDEX (tournament_id),
    INDEX (player_id)
) ENGINE=InnoDB;

-- MATCHES
CREATE TABLE IF NOT EXISTS matches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tournament_id INT NOT NULL,
    round INT NOT NULL,
    match_number INT DEFAULT 1,
    team1_id INT NULL,
    team2_id INT NULL,
    team1_score INT DEFAULT 0,
    team2_score INT DEFAULT 0,
    winner_id INT NULL,
    status ENUM('pending', 'active', 'completed') DEFAULT 'pending',
    is_live TINYINT(1) NOT NULL DEFAULT 0,
    started_at BIGINT NULL,
    halftime_done TINYINT(1) NOT NULL DEFAULT 0,
    second_half_at BIGINT NULL,
    INDEX (tournament_id),
    INDEX (team1_id),
    INDEX (team2_id),
    INDEX (winner_id)
) ENGINE=InnoDB;

-- MATCH GOALS
CREATE TABLE IF NOT EXISTS match_goals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    match_id INT NOT NULL,
    team_id INT NOT NULL,
    player_id INT NOT NULL,
    minute INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX (match_id),
    INDEX (team_id),
    INDEX (player_id)
) ENGINE=InnoDB;

-- DEFAULT ADMIN
INSERT IGNORE INTO users (id, username, password_hash, role) VALUES 
(1, 'Bishista_Carkey', '$2y$10$sFpQPCBm5sTmvN8WcIwzMeN3ZjoJN5Xcb1vl9bAxs8fN1jj/ky1Oe', 'admin');