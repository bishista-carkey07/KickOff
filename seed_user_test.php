<?php
require 'backend/db.php';
$pdo = DB::getInstance();

$pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
$pdo->exec("TRUNCATE TABLE matches;");
$pdo->exec("TRUNCATE TABLE team_roster;");
$pdo->exec("TRUNCATE TABLE teams;");
$pdo->exec("TRUNCATE TABLE players;");
$pdo->exec("TRUNCATE TABLE tournaments;");
$pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");

// Create Alpha Tournament
$pdo->exec("INSERT INTO tournaments (id, name, mode, status) VALUES (1, 'Alpha Test (6 Teams + 14 Draft Pool)', 'alpha', 'signing_up');");

// 1. Manually insert the 6 teams that the user expects
for ($t = 1; $t <= 6; $t++) {
    $pdo->exec("INSERT INTO teams (id, tournament_id, name) VALUES ($t, 1, 'Manual Team $t');");
    for ($p = 1; $p <= 7; $p++) {
        $pos = ($p == 1) ? 'GK' : 'MF';
        $pName = "MT" . $t . "_P" . $p;
        $pdo->exec("INSERT INTO players (display_name, position, player_code) VALUES ('$pName', '$pos', 'M$t$p');");
        $pid = $pdo->lastInsertId();
        $pdo->exec("INSERT INTO team_roster (tournament_id, team_id, player_id) VALUES (1, $t, $pid);");
    }
}

// 2. Register 14 Individuals exactly matching (will form 2 Draft teams later)
for ($i = 1; $i <= 14; $i++) {
    $pos = ($i <= 2) ? 'GK' : 'MF'; // 2 GKs for exactly 2 drafted teams
    $name = "DraftCandidate_$i";
    $pdo->exec("INSERT INTO players (display_name, position, player_code) VALUES ('$name', '$pos', 'IND_$i');");
    $pid = $pdo->lastInsertId();
    $pdo->exec("INSERT INTO team_roster (tournament_id, player_id, is_sub) VALUES (1, $pid, 0);");
}

echo "Database successfully restored to user scenario (6 Manual Teams + 14 Individuals Waitlist).\n";
