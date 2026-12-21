<?php
// Salas exclusivas de SOMOS 42. Nunca se recibe el municipio desde el navegador.
if (!isset($db,$member,$action,$brand,$id,$zones,$global,$version) || !$member || $brand!=='42') {
    http_response_code(404);exit;
}
$town=$zones[3]??'';
$local=preg_match('~^Colombia/76/(76[0-9]{3})$~D',$town,$parts)
    && isset(json_decode(file_get_contents(__DIR__.'/divipola.json'),true)['76']['municipios'][$parts[1]]);
if (!$local && !$global) fail('Conecta requiere un municipio del Valle en tu perfil.',403);
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS chat42(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,town TEXT,author TEXT REFERENCES users(id) ON DELETE CASCADE,
 body TEXT NOT NULL,state TEXT DEFAULT 'visible',created TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS chat42_room ON chat42(town,state,seq);
CREATE TABLE IF NOT EXISTS chat42_blocks(
 seq INTEGER PRIMARY KEY AUTOINCREMENT,owner TEXT REFERENCES users(id) ON DELETE CASCADE,
 target TEXT REFERENCES users(id) ON DELETE CASCADE,town TEXT,UNIQUE(owner,target,town));
SQL);
$alias=fn($room,$user)=>'Vecino '.strtoupper(substr(hash('sha256','conecta42/'.$room.'/'.$user),0,8));
if ($action==='conectaLista') {
    $rows=$local?queryDb("SELECT seq,author,body,created FROM chat42 c WHERE town=? AND state='visible'
        AND created>=datetime('now','-1 day') AND NOT EXISTS(
          SELECT 1 FROM chat42_blocks b WHERE b.town=c.town AND
          ((b.owner=? AND b.target=c.author) OR (b.target=? AND b.owner=c.author)))
        ORDER BY seq DESC LIMIT 50",[$town,$id,$id])->fetchAll(PDO::FETCH_ASSOC):[];
    foreach ($rows as $i=>$row) {
        $rows[$i]['mine']=$row['author']===$id;
        $rows[$i]['alias']=$alias($town,$row['author']);
        unset($rows[$i]['author']);
    }
    $blocks=[];
    foreach(queryDb('SELECT seq,target FROM chat42_blocks WHERE owner=? AND town=?',[$id,$town]) as $b){
        $blocks[]=['seq'=>$b['seq'],'alias'=>$alias($town,$b['target'])];
    }
    $reports=$global?queryDb("SELECT seq,town,body,created FROM chat42 WHERE state='reported' ORDER BY seq LIMIT 50")->fetchAll(PDO::FETCH_ASSOC):[];
    respond(['items'=>array_reverse($rows),'blocked'=>$blocks,'reports'=>$reports]);
}
if(field('version')!==$version)fail('Actualiza la página para continuar.',409);
if($action==='conectaEnviar' && $local) {
    $body=field('texto',500);
    if(field('acepto')!=='si')fail('Confirma que quieres compartir en tu municipio.');
    if(preg_match('~@|https?://|www[.]|(?:[0-9][ .()-]*){7}|[<>]~iu',$body))fail('Evita enlaces, teléfonos, correos y etiquetas.');
    limitRequests('chat42:'.$id,30);
    $db->beginTransaction();
    queryDb("DELETE FROM chat42 WHERE (state='visible' AND created<datetime('now','-1 day')) OR created<datetime('now','-30 days')");
    queryDb('INSERT INTO chat42(town,author,body) VALUES(?,?,?)',[$town,$id,$body]);
    $ref=$db->lastInsertId();
    queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[$id,'chat42-'.$ref,$version]);
    $db->commit();
    respond(['ok'=>true]);
}
$ref=field('ref',18);
if(!ctype_digit($ref))fail('Referencia inválida.');
$db->beginTransaction();
if($action==='conectaDesbloquear'){
    $update=queryDb('DELETE FROM chat42_blocks WHERE seq=? AND owner=? AND town=?',[$ref,$id,$town]);
}elseif($action==='conectaModerar' && $global){
    $state=choice('decision',['retirar','restaurar'])==='retirar'?'removed':'visible';
    $update=queryDb("UPDATE chat42 SET state=? WHERE seq=? AND state='reported'",[$state,$ref]);
    $action.='-'.$state;
}else{
    $author=queryDb("SELECT author FROM chat42 WHERE seq=? AND town=? AND state='visible' AND created>=datetime('now','-1 day')",[$ref,$town])->fetchColumn();
    if(!$author)fail('Mensaje no disponible.',404);
    if($action==='conectaRetirar' && $author===$id){
        $update=queryDb("UPDATE chat42 SET state='removed',body='' WHERE seq=?",[$ref]);
    }elseif($action==='conectaReportar' && $author!==$id){
        $update=queryDb("UPDATE chat42 SET state='reported' WHERE seq=?",[$ref]);
    }elseif($action==='conectaBloquear' && $author!==$id){
        $update=queryDb('INSERT OR IGNORE INTO chat42_blocks(owner,target,town) VALUES(?,?,?)',[$id,$author,$town]);
    }else fail('Sin permiso.',403);
}
if($update->rowCount()!==1)fail('La solicitud ya no está disponible.',409);
queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,$ref]);
$db->commit();
respond(['ok'=>true]);
