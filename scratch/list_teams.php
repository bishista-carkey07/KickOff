<?php
$pdo = new PDO('mysql:host=localhost;dbname=kickoff_db', 'root', 'Bishu7009@');
$teams = $pdo->query('SELECT name FROM teams')->fetchAll(PDO::FETCH_COLUMN);
echo implode("\n", $teams);
