<?php
if (!isset($db,$member,$dir,$brand,$profile,$global,$id) || !$member) {http_response_code(403);exit;}
if (!$global && !in_array($action,['cmsNoticias','cmsVer'],true)) fail('Sin permiso.',403);
$db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS cms_media(id INTEGER PRIMARY KEY,hash TEXT UNIQUE,mime TEXT,bytes INTEGER,name TEXT,folder TEXT,tags TEXT);
CREATE TABLE IF NOT EXISTS cms_posts(id INTEGER PRIMARY KEY,title TEXT,kind TEXT,body TEXT,tags TEXT,live INTEGER,revision INTEGER DEFAULT 1,updated TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS cms_dest(post INTEGER REFERENCES cms_posts,brand TEXT REFERENCES programs,zone TEXT,PRIMARY KEY(post,brand,zone));
CREATE INDEX IF NOT EXISTS cms_audience ON cms_dest(brand,zone,post);
CREATE TABLE IF NOT EXISTS cms_links(post INTEGER REFERENCES cms_posts,asset INTEGER REFERENCES cms_media,PRIMARY KEY(post,asset));
SQL);
$library=$dir.'/cms-media';
if (is_link($library)) fail('Biblioteca no disponible.',503);
$kinds=['Fotografías','Álbumes','Videos','Audios','Documentos','Noticias','Artículos','Banners','Historias comunitarias','Manuales','Cursos','Encuestas','Concursos','Premios','Medallas','Retos','Actividades','Eventos','Convocatorias','Material institucional'];
$types=['image/jpeg'=>'jpg','audio/mpeg'=>'mp3','video/mp4'=>'mp4','application/pdf'=>'pdf'];
$programs=queryDb('SELECT id,name FROM programs')->fetchAll();
$national=strtolower($profile['pais'])==='colombia';
$dep=$profile['departamento'];
$town=$profile['municipio'];
$audience=[$national?'CO':'EXT'];
if ($national) {
    $audience[]='D'.$dep;
    $audience[]='M'.$town;
    foreach(['barrio','vereda','corregimiento'] as $level)
        if (!empty($profile[$level])) $audience[]=$town.':'.$level.':'.trim($profile[$level]);
}
if ($brand==='42' && (!$national || $dep!='76')) $audience=['none'];
$visible='p.live=1 AND EXISTS(SELECT 1 FROM cms_dest d WHERE d.post=p.id AND d.brand=? AND d.zone IN ('.implode(',',array_fill(0,count($audience),'?')).'))';
$log=function($ref)use($id,$action){
    queryDb('INSERT INTO audit(actor,action,target) VALUES(?,?,?)',[$id,$action,'cms/'.$ref]);
};
$used=fn()=>(int)queryDb('SELECT COALESCE(SUM(bytes),0) FROM cms_media')->fetchColumn();
$space=function()use($used,$dir){
    $bytes=$used();
    $quota=(int)getenv('NVC_CMS_BYTES');
    $free=@disk_free_space($dir);
    return ['bytes'=>$bytes,'quota'=>$quota,'free'=>$free===false?null:($quota>0?min($free,max(0,$quota-$bytes)):$free)];
};
if ($action==='cmsVer'){
    $asset=field('asset',16);
    $row=queryDb('SELECT * FROM cms_media WHERE id=?',[$asset])->fetch();
    if (!$row || (!$global && !queryDb("SELECT 1 FROM cms_posts p JOIN cms_links l ON l.post=p.id WHERE l.asset=? AND $visible",[$asset,$brand,...$audience])->fetchColumn())) fail('Recurso no disponible.',404);
    $file=$library.'/'.$row['hash'];
    if (!isset($types[$row['mime']]) || !preg_match('/^[a-f0-9]{64}$/D',$row['hash']) || !is_file($file) || is_link($file)) fail('Recurso no disponible.',404);
    session_write_close();
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    header('Content-Type: '.$row['mime']);
    header('Content-Disposition: attachment; filename="recurso.'.$types[$row['mime']].'"');
    readfile($file);exit;
}
if ($action==='cmsArchivo'){
    if (field('derechos')!=='si') fail('Confirma los derechos de publicación.');
    $file=$_FILES['archivo']??[];
    if (($file['error']??1)!==UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name']) || $file['size']<1 || $file['size']>33554432) fail('Revisa el archivo y el límite de carga del servidor.');
    $name=field('nombre',160);
    $folder=field('carpeta',80,true);
    $tags=field('etiquetas',160,true);
    $path=$file['tmp_name'];
    if (!class_exists('finfo')) fail('Falta Fileinfo en el servidor.',503);
    $mime=(new finfo(FILEINFO_MIME_TYPE))->file($path);
    $ext=strtolower(pathinfo($name,PATHINFO_EXTENSION));
    if (in_array($mime,['image/jpeg','image/png','image/webp'],true)){
        $size=@getimagesize($path);
        if (!$size || $size[0]*$size[1]>12000000 || !function_exists('imagecreatefromstring') || !in_array($ext,['jpg','jpeg','png','webp'],true)) fail('Usa una imagen de hasta 12 megapíxeles y verifica GD.');
        $src=@imagecreatefromstring(file_get_contents($path));
        if (!$src) fail('Imagen no válida.');
        $scale=min(1,1920/max($size[0],$size[1]));
        $w=max(1,(int)round($size[0]*$scale));$h=max(1,(int)round($size[1]*$scale));
        $dst=imagecreatetruecolor($w,$h);
        imagefill($dst,0,0,0xffffff);
        imagecopyresampled($dst,$src,0,0,0,0,$w,$h,$size[0],$size[1]);
        if (!imagejpeg($dst,$path,86)) fail('No se pudo optimizar la imagen.');
        $mime='image/jpeg';
        $name=pathinfo($name,PATHINFO_FILENAME).'.jpg';
    } elseif (!isset($types[$mime]) || $ext!==$types[$mime]) fail('Formato no admitido.');
    if ($mime==='application/pdf' && preg_match('~/((OpenAction|JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|Encrypt)\b|[A-Za-z]*#[a-f0-9]{2})~i',file_get_contents($path))) fail('Solo se admiten documentos PDF estáticos.');
    clearstatcache();
    $hash=hash_file('sha256',$path);
    $bytes=filesize($path);
    if (!$bytes) fail('Archivo vacío.');
    if (!is_dir($library) && !mkdir($library,0700)) fail('No se pudo crear la biblioteca.',503);
    $db->beginTransaction();
    $added=queryDb('INSERT OR IGNORE INTO cms_media(hash,mime,bytes,name,folder,tags) VALUES(?,?,?,?,?,?)',[$hash,$mime,$bytes,$name,$folder,$tags])->rowCount();
    $item=queryDb('SELECT id FROM cms_media WHERE hash=?',[$hash])->fetchColumn();
    if ($added) {
        $quota=(int)getenv('NVC_CMS_BYTES');
        if ($quota>0 && $used()>$quota) fail('Capacidad de la biblioteca agotada.',507);
        if (is_link($library.'/'.$hash) || !move_uploaded_file($path,$library.'/'.$hash)) fail('No se pudo almacenar el archivo.',507);
    }
    $log($item);$db->commit();
    respond(['asset'=>$item,'added'=>(bool)$added]);
}
if ($action==='cmsOrganizar') {
    $asset=field('asset',16);
    $db->beginTransaction();
    if (!queryDb('UPDATE cms_media SET folder=?,tags=? WHERE id=?',[field('carpeta',80,true),field('etiquetas',160,true),$asset])->rowCount()) fail('Recurso no encontrado.',404);
    $log($asset);$db->commit();respond(['ok'=>true]);
}
$db->exec("CREATE TABLE IF NOT EXISTS voces42(post INTEGER PRIMARY KEY REFERENCES cms_posts(id) ON DELETE CASCADE,source TEXT NOT NULL)");
if ($action==='cmsGuardar'){
    $payload=json_decode(field('datos',26000),true);
    if (!is_array($payload)) fail('Datos incompletos.');
    foreach(['programs','zones','assets'] as $key) {
        if (!is_array($payload[$key]??null) || array_filter($payload[$key],fn($v)=>!is_string($v))) fail('Revisa las selecciones.');
        $payload[$key]=array_unique($payload[$key]);
    }
    if (!$payload['programs'] || !$payload['zones'] || array_diff($payload['programs'],array_column($programs,'id'))) fail('Selecciona programas y territorios.');
    $catalog=json_decode(file_get_contents(__DIR__.'/divipola.json'),true);
    $pairs=[];
    foreach ($payload['zones'] as $zone){
        $valid=in_array($zone,['CO','EXT'],true);
        $valle=false;
        if (preg_match('/^D([0-9]{2})$/D',$zone,$match)) {
            $valid=isset($catalog[$match[1]]);
            $valle=$match[1]==='76';
        } elseif (preg_match('/^(?:M([0-9]{5})|([0-9]{5}):(barrio|vereda|corregimiento):[^\x00-\x1f]{1,120})$/uD',$zone,$match)) {
            $code=$match[1]?:$match[2];
            $state=substr($code,0,2);
            $valid=isset($catalog[$state]['municipios'][$code]);
            $valle=$state==='76';
        }
        if (!$valid) fail('Destino no válido.');
        foreach ($payload['programs'] as $program){
            if ($program==='42' && !$valle) {
                if ($zone==='CO') $pairs[$program]['D76']=true;
                continue;
            }
            $pairs[$program][$zone]=true;
        }
    }
    if (count($pairs)!==count($payload['programs'])) fail('SOMOS 42 requiere destinos del Valle del Cauca.');
    $public42=field('web42',2,true)==='si';
    if ($public42) {
        $source=field('fuente',500);
        if ($brand!=='42' || $payload['programs']!==['42'] || field('tipo')!=='Noticias'
            || array_filter($payload['zones'],fn($z)=>!preg_match('/^M76[0-9]{3}$/D',$z))
            || !filter_var($source,FILTER_VALIDATE_URL) || parse_url($source,PHP_URL_SCHEME)!=='https' || parse_url($source,PHP_URL_USER)!==null)
            fail('Elige Noticias, solo SOMOS 42, municipios del Valle y una fuente https válida.');
    }
    $post=field('post',16,true);
    $values=[field('titulo',120),choice('tipo',$kinds),field('detalle',5000),field('etiquetas',160,true),(int)choice('publicar',['0','1'])];
    $db->beginTransaction();
    if ($post===''){
        queryDb('INSERT INTO cms_posts(title,kind,body,tags,live) VALUES(?,?,?,?,?)',$values);
        $post=$db->lastInsertId();
    } else {
        if (!queryDb('UPDATE cms_posts SET title=?,kind=?,body=?,tags=?,live=?,updated=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND revision=?',[...$values,$post,field('revision',16)])->rowCount()) fail('La publicación cambió. Vuelve a cargar antes de editar.',409);
        queryDb('DELETE FROM cms_dest WHERE post=?',[$post]);
        queryDb('DELETE FROM cms_links WHERE post=?',[$post]);
    }
    foreach ($pairs as $program=>$zonesForBrand) foreach ($zonesForBrand as $zone=>$flag) queryDb('INSERT INTO cms_dest VALUES(?,?,?)',[$post,$program,$zone]);
    foreach ($payload['assets'] as $asset)
        if (!queryDb('INSERT INTO cms_links SELECT ?,id FROM cms_media WHERE id=?',[$post,$asset])->rowCount()) fail('Recurso inexistente.');
    queryDb('DELETE FROM voces42 WHERE post=?',[$post]);
    if ($public42) queryDb('INSERT INTO voces42 VALUES(?,?)',[$post,$source]);
    $log($post);$db->commit();respond(['ok'=>true,'post'=>$post]);
}
if (!in_array($action,['cmsNoticias','cmsBiblioteca','cmsLista'],true)) fail('Acción no válida.');
$offset=max(0,(int)field('offset',10,true));
$term='%'.field('buscar',80,true).'%';
if ($action==='cmsBiblioteca'){
    $rows=queryDb('SELECT id,name,folder,tags,mime,bytes FROM cms_media WHERE name LIKE ? OR folder LIKE ? OR tags LIKE ? ORDER BY id DESC LIMIT 21 OFFSET ?',[$term,$term,$term,$offset])->fetchAll();
    respond(['items'=>$rows,'storage'=>$space()]);
}
$admin=$action==='cmsLista';
$filter=$admin?'1=1':$visible;
$rows=queryDb("SELECT p.* FROM cms_posts p WHERE $filter AND (title LIKE ? OR kind LIKE ? OR tags LIKE ?) ORDER BY updated DESC,id DESC LIMIT 21 OFFSET ?",[...($admin?[]:[$brand,...$audience]),$term,$term,$term,$offset])->fetchAll();
foreach($rows as &$row){
    $row['assets']=queryDb('SELECT id,name,mime FROM cms_media m JOIN cms_links l ON l.asset=m.id WHERE post=?',[$row['id']])->fetchAll();
    if ($admin) $row['source']=queryDb('SELECT source FROM voces42 WHERE post=?',[$row['id']])->fetchColumn();
    if ($admin) $row['dest']=queryDb('SELECT brand,zone FROM cms_dest WHERE post=?',[$row['id']])->fetchAll();
}
respond(['items'=>$rows,'programs'=>$programs,'kinds'=>$kinds]);
