<?php
if (!isset($role) || $role!=='Superadministrador' || !$member) failAccess();
function failAccess(): never {http_response_code(403);exit;}
if ($action==='gestion') {
    respond([
        'tasks'=>queryDb('SELECT task,enabled FROM tasks WHERE brand=?',[$brand])->fetchAll(PDO::FETCH_KEY_PAIR),
        'queue'=>queryDb('SELECT state,count(*) FROM outbox WHERE brand=? GROUP BY state',[$brand])->fetchAll(PDO::FETCH_KEY_PAIR),
        'roles'=>queryDb('SELECT u.id,u.role,u.scope FROM users u JOIN memberships m ON m.user=u.id WHERE m.brand=?',[$brand])->fetchAll(),
        'requests'=>queryDb('SELECT id,kind,detail,status,created FROM requests ORDER BY id DESC LIMIT 100')->fetchAll(),
        'audit'=>queryDb('SELECT * FROM audit ORDER BY rowid DESC LIMIT 100')->fetchAll(),
        'mail'=>queryDb('SELECT ref,kind,status,created FROM deliveries ORDER BY rowid DESC LIMIT 100')->fetchAll(),
        'consent'=>queryDb('SELECT purpose,accepted,count(*) AS decisions FROM decisions GROUP BY purpose,accepted')->fetchAll()
    ]);
}
$db->beginTransaction();
$target=field('id');
if ($action==='automatizar') {
    $task=choice('id',['recordatorios','certificados','reconocimientos']);
    $enable=choice('estado',['activar','pausar'])==='activar'?1:0;
    $st=queryDb('INSERT INTO tasks VALUES(?,?,?) ON CONFLICT(brand,task) DO UPDATE SET enabled=excluded.enabled',[$brand,$task,$enable]);
    $target=$brand.'/'.$task.'/'.$enable;
} elseif ($action==='asignar') {
    $newRole=choice('rol',['Voluntario','Coordinador departamental','Coordinador municipal','Coordinador comunitario','Gestor de actividades','Administrador institucional']);
    $levels=['Coordinador departamental'=>2,'Coordinador municipal'=>3,'Coordinador comunitario'=>4];
    $assigned=field('zona',500,true);
    if (isset($levels[$newRole]) || $newRole==='Gestor de actividades') {
        $parts=explode('/',$assigned);
        if (in_array('',$parts,true) || count($parts)!==($levels[$newRole]??3)) fail('Revisa el nivel territorial.');
        if ($parts[0]==='Colombia') {
            $d=json_decode(file_get_contents(__DIR__.'/divipola.json'),true);
            if (!isset($d[$parts[1]]) || (isset($parts[2]) && !isset($d[$parts[1]]['municipios'][$parts[2]]))) fail('Código DIVIPOLA inválido.');
        }
    } else $assigned='';
    $st=queryDb("UPDATE users SET role=?,scope=? WHERE id=? AND role!='Superadministrador' AND id IN (SELECT user FROM memberships WHERE brand=?)",[$newRole,$assigned,$target,$brand]);
    $target.='/'.$newRole.'/'.$assigned;
} elseif ($action==='tramitar') {
    $state=choice('estado',['En trámite','Atendida']);
    $st=queryDb('UPDATE requests SET status=? WHERE id=?',[$state,$target]);
    $target.='/'.$state;
} elseif ($action==='rebote') {
    $st=queryDb("UPDATE deliveries SET status='rebote' WHERE ref=? AND status='aceptado'",[$target]);
} else fail('Operación inválida.',400);
if (!$st->rowCount()) fail('Registro no disponible.');
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$target]);
$db->commit();
respond(['ok'=>true]);
