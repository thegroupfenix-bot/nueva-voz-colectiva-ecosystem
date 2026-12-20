<?php
if (!isset($db,$action,$version)) {http_response_code(404);exit;}
$types=['Profesional universitario','Tecnólogo','Técnico','Oficio o experiencia práctica','Estudiante','Emprendedor','Comerciante','Otro','Sin ocupación actual'];
$prof=explode('|','Medicina|Enfermería|Veterinaria|Derecho|Contaduría|Administración|Ingeniería|Arquitectura|Psicología|Trabajo social|Docencia|Comunicación|Diseño|Sistemas|Agronomía');
$trades=explode('|','Maestro de construcción|Albañil|Electricista|Plomero|Soldador|Carpintero|Pintor|Mecánico|Conductor|Panadero|Cocinero|Vendedor|Agricultor|Costurero|Peluquero|Fotógrafo|Logística|Primeros auxilios|Informática');
$catalogSkills=array_combine($types,[$prof,['Desarrollo de software','Gestión empresarial','Logística','Redes','Producción agrícola','Gestión ambiental'],array_merge(['Auxiliar de enfermería','Contabilidad','Mantenimiento de equipos'], $trades),$trades,array_merge($prof,$trades),$trades,['Comercio local','Ventas','Comercio electrónico'],[],['Sin ocupación actual']]);
$db->exec("CREATE TABLE IF NOT EXISTS skill_options(brand TEXT,kind TEXT,label TEXT,PRIMARY KEY(brand,kind,label));
CREATE TABLE IF NOT EXISTS talents(user TEXT REFERENCES users(id) ON DELETE CASCADE,brand TEXT,skills TEXT,experience TEXT,shared INTEGER,policy TEXT,PRIMARY KEY(user,brand))");
function skillOptions($brand){
    global $catalogSkills;
    $list=$catalogSkills;
    foreach(queryDb('SELECT kind,label FROM skill_options WHERE brand=?',[$brand]) as $r)$list[$r['kind']][]=$r['label'];
    return $list;
}
function skillText($value){
    if(!is_string($value)||!preg_match('/^[^<>\\p{C}]{1,90}$/uD',$value)||trim($value)==='')fail('Revisa la competencia indicada.');
    return trim($value);
}
function saveSkills($id,$brand,$version){
    $options=skillOptions($brand);
    $items=json_decode(field('saberes',4000),true);
    if(!is_array($items)||!array_is_list($items)||count($items)>15)fail('Revisa tus saberes.');
    $clean=[];
    foreach($items as $row){
        $kind=skillText($row['kind']??null);
        $label=skillText($row['label']??null);
        if(!isset($options[$kind])||(!in_array($label,$options[$kind],true)&&($row['other']??false)!==true))fail('Elige una opción del catálogo u Otro.');
        $clean[]=['kind'=>$kind,'label'=>$label,'other'=>!in_array($label,$options[$kind],true)];
    }
    $share=field('banco',2,true);
    if(!in_array($share,['','si'],true)||($share && !$clean)) fail('Añade un saber antes de autorizar su consulta.');
    $experience=field('experiencia',120,true);
    if(!$clean)$experience='';
    queryDb('INSERT OR REPLACE INTO talents(user,brand,skills,experience,shared,policy) VALUES(?,?,?,?,?,?)',[$id,$brand,json_encode($clean),$experience,(int)(bool)$share,$version]);
    queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,?,?)',[$id,'talentos-v1-'.$brand,(int)(bool)$share,$version]);
}
