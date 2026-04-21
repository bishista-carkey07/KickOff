<?php
require 'backend/db.php';

// Mock session and get data
$_SESSION['role'] = 'admin';
$_GET['action'] = 'generate_bracket';

// We need to bypass php://input, let's just make a function call or do it directly.
// Actually, it's easier to just do:
$pdo = DB::getInstance();
$tid = 1;

$existing = $pdo->prepare("SELECT COUNT(*) FROM matches WHERE tournament_id = ?");
$existing->execute([$tid]);
if ((int)$existing->fetchColumn() > 0) {
    $pdo->prepare("DELETE FROM matches WHERE tournament_id = ?")->execute([$tid]);
}

$stmt = $pdo->prepare("SELECT id FROM teams WHERE tournament_id=?");
$stmt->execute([$tid]);
$tids = $stmt->fetchAll(PDO::FETCH_COLUMN);
$N = count($tids);
shuffle($tids);
$pdo->prepare("DELETE FROM matches WHERE tournament_id=?")->execute([$tid]);

$P = 1; while ($P < $N) $P *= 2;
$byes        = $P - $N;
$total_rounds = (int)log($P, 2);
$first_round_teams = ($N > ($P / 2)) ? 2 * ($N - ($P / 2)) : $N;

$ins = $pdo->prepare("INSERT INTO matches (tournament_id,round,match_number,team1_id,team2_id) VALUES (?,?,?,?,?)");

$play_in = array_slice($tids, 0, $first_round_teams);
$carry   = array_slice($tids, $first_round_teams);

for ($i = 0; $i < count($play_in); $i += 2) {
    $ins->execute([$tid, 1, ($i/2)+1, $play_in[$i], $play_in[$i+1]]);
}

$next_round_slots = array_fill(0, (int)(count($play_in) / 2), null);
$r2_slots = [];
$carry_index = 0;
$winner_index = 0;
while ($winner_index < count($next_round_slots) || $carry_index < count($carry)) {
    if ($winner_index < count($next_round_slots)) {
        $r2_slots[] = null;
        $winner_index++;
    }
    if ($carry_index < count($carry)) {
        $r2_slots[] = $carry[$carry_index++];
    }
}

for ($i = 0; $i < count($r2_slots); $i += 2) {
    $ins->execute([$tid, 2, ($i/2)+1, $r2_slots[$i], $r2_slots[$i+1] ?? null]);
}

for ($r = 3; $r <= $total_rounds; $r++) {
    $cnt = (int)($P / pow(2, $r));
    for ($mn = 1; $mn <= $cnt; $mn++) {
        $ins->execute([$tid, $r, $mn, null, null]);
    }
}

echo "Bracket Generated. N=$N, rounds=$total_rounds, Teams in R1=$first_round_teams \n";

// Fetch it
$stmt = $pdo->prepare("SELECT m.id, m.round, m.match_number, t1.name as t1, t2.name as t2 FROM matches m LEFT JOIN teams t1 ON m.team1_id = t1.id LEFT JOIN teams t2 ON m.team2_id = t2.id WHERE m.tournament_id = ? ORDER BY m.round, m.match_number");
$stmt->execute([$tid]);
$matches = $stmt->fetchAll();
foreach ($matches as $m) {
    echo "Round {$m['round']}, Match {$m['match_number']}: " . ($m['t1'] ?? 'TBD') . " vs " . ($m['t2'] ?? 'TBD') . "\n";
}
