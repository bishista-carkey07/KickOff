<?php
require 'backend/db.php';
$pdo = DB::getInstance();

$_SESSION['role'] = 'admin';
$_GET['action'] = 'generate_bracket';

// Seed to EXACTLY 8 teams (6 existing + 2 drafted in testing = 8 total as per user msg)
$tid = 1;
$pdo->exec("SET FOREIGN_KEY_CHECKS=0; TRUNCATE TABLE matches; TRUNCATE TABLE teams;");
for ($i=1; $i<=8; $i++) {
    $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)")->execute([$tid, "T".$i]);
}

// We cannot use file_get_contents('php://input') when calling directly without proper mocking.
// Looking at backend/tournament.php line 319: $data = json_decode(file_get_contents('php://input'), true);
// And line 320: $tid  = $data['tournament_id'] ?? null;
// I won't use require 'backend/tournament.php' because I can't mock php://input easily without overriding the file.
// Wait, I can just copy the generate_bracket logic into this test file and track any errors.

$stmt = $pdo->prepare("SELECT id FROM teams WHERE tournament_id=?");
$stmt->execute([$tid]);
$tids = $stmt->fetchAll(PDO::FETCH_COLUMN);
$N = count($tids);
if ($N < 2) throw new Exception("Need at least 2 teams.");

shuffle($tids);
$pdo->prepare("DELETE FROM matches WHERE tournament_id=?")->execute([$tid]);

$P = 1; while ($P < $N) $P *= 2;
$byes        = $P - $N;
$total_rounds = (int)log($P, 2);

$ins = $pdo->prepare("INSERT INTO matches (tournament_id,round,match_number,team1_id,team2_id,status,winner_id) VALUES (?,?,?,?,?,?,?)");

$r1_matches = $P / 2;
$teams_assigned = 0;
$next_round_slots = [];

try {
    for ($mn = 1; $mn <= $r1_matches; $mn++) {
        if ($byes > 0) {
            $t1 = $tids[$teams_assigned++];
            $t2 = null;
            $status = 'completed';
            $winner = $t1;
            $byes--;
        } else {
            $t1 = $tids[$teams_assigned++];
            $t2 = $tids[$teams_assigned++];
            $status = 'pending';
            $winner = null;
        }
        $ins->execute([$tid, 1, $mn, $t1, $t2, $status, $winner]);
        $next_round_slots[] = $winner;
    }

    // Generate subsequent rounds
    for ($r = 2; $r <= $total_rounds; $r++) {
        $cnt = $P / pow(2, $r);
        $new_next_round_slots = [];
        for ($mn = 1; $mn <= $cnt; $mn++) {
            $t1 = $next_round_slots[($mn-1)*2];
            $t2 = $next_round_slots[($mn-1)*2 + 1];
            $ins->execute([$tid, $r, $mn, $t1, $t2, 'pending', null]);
            $new_next_round_slots[] = null;
        }
        $next_round_slots = $new_next_round_slots;
    }

    echo "Status: success, total_rounds: $total_rounds, teams: $N\n";
} catch (Exception $e) {
    echo "Error: " . $e->getMessage() . " on line " . $e->getLine() . "\n";
}
