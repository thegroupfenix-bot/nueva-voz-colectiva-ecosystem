<?php
if (!isset($db,$action,$version)) {http_response_code(404);exit;}
$commercialHash=hash_file('sha256',__DIR__.'/permisos-comerciales.html');
const CHANNELS=['email','sms','whatsapp','llamadas'];

function destinations(string $email,array $profile): array {
    return ['email'=>$email,'sms'=>$profile['telefono']??'','whatsapp'=>$profile['whatsapp']??'','llamadas'=>$profile['telefono']??''];
}
function commercialChoice(array $contacts): array {
    global $commercialHash,$version;
    if (field('version')!==$version || field('anexo')!==$commercialHash)
        fail('El aviso cambió. Recarga y vuelve a leerlo antes de aceptar.',409);
    $raw=field('canales',64,true);
    $list=$raw===''?[]:explode(',',$raw);
    if (array_diff($list,CHANNELS) || count($list)!==count(array_unique($list)))
        fail('Canal no válido.',422);
    foreach ($list as $channel) if (empty($contacts[$channel]))
        fail('Registra primero el dato de contacto de ese canal.',422);
    return $list;
}
function saveChoices(string $id,array $contacts,array $list,string $source): void {
    global $commercialHash;
    foreach (CHANNELS as $key) {
        $purpose='beneficios:'.$key.':'.$source.':'.hash('sha256',$contacts[$key]);
        queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,?,?)',
            [$id,$purpose,(int)in_array($key,$list,true),$commercialHash]);
    }
}
function activeChoices(string $id,array $contacts): array {
    global $commercialHash;
    $active=[];
    foreach (CHANNELS as $key) {
        $last=queryDb("SELECT purpose,accepted,policy,datetime(created,'+12 months')>CURRENT_TIMESTAMP vigente FROM decisions WHERE subject=? AND purpose LIKE ? ORDER BY id DESC LIMIT 1",[$id,'beneficios:'.$key.':%'])->fetch();
        if ($last && $last['accepted'] && $last['vigente'] && $last['policy']===$commercialHash
            && !empty($contacts[$key]) && str_ends_with($last['purpose'],':'.hash('sha256',$contacts[$key]))) $active[]=$key;
    }
    return $active;
}
