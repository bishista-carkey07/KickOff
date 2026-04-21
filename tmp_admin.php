<?php
require_once 'backend/db.php';
$pdo = DB::getInstance();
$pdo->exec("UPDATE users SET role='admin' WHERE username='unique123'");
echo "Success";
