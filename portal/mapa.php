<?php
if (!isset($member,$brand,$action) || !$member || $brand!=='42' || $action!=='mapa') {http_response_code(404);exit;}
$db->exec('CREATE TABLE IF NOT EXISTS municipal_public(activity INTEGER PRIMARY KEY REFERENCES activities(id) ON DELETE CASCADE)');
respond(['activities'=>queryDb("SELECT substr(scope,13) AS code,title,day,kind FROM activities JOIN municipal_public ON activity=id WHERE brand='42' AND day>=? AND NOT EXISTS(SELECT 1 FROM schedules WHERE schedules.activity=activities.id AND release>date('now','-5 hours')) ORDER BY day",[gmdate('Y-m-d',time()-18000)])->fetchAll()]);
