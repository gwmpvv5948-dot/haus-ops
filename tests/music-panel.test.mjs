import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MusicPanel} from '../custom_components/haus_ops/frontend/music-panel.js';
function fixture(){
 const states={
  'media_player.a_offline':{state:'unavailable',attributes:{friendly_name:'Offline'}},
  'media_player.b_idle':{state:'idle',attributes:{friendly_name:'Bereit',volume_level:.07,supported_features:4}},
  'media_player.c_paused':{state:'paused',attributes:{friendly_name:'Pause'}},
  'media_player.d_unknown':{state:'unknown',attributes:{friendly_name:'Unbekannt'}},
 };
 const panel={demo:false,config:{},ha:{states},state(id){return states[id];},circuits:{load(){},registry:{entities:[...Object.keys(states),'media_player.e_missing'].map(entity_id=>({entity_id,platform:'sonos'}))}},render(){}};
 return new MusicPanel(panel);
}
test('Available idle and paused rooms precede unavailable, unknown and missing rooms',()=>{
 const music=fixture();
 assert.deepEqual(music.roomList().map(r=>r.id),['media_player.b_idle','media_player.c_paused','media_player.a_offline','media_player.d_unknown','media_player.e_missing']);
 music.localRoom='media_player.c_paused';
 assert.equal(music.roomList()[music.selected()].id,'media_player.c_paused');
 music.panel.ha.states['media_player.c_paused'].state='unavailable';
 assert.equal(music.roomList()[music.selected()].id,'media_player.c_paused');
});
test('Volume buttons move by two percentage points, retaining 0–100 boundaries',async()=>{
 const music=fixture();music.localRoom='media_player.b_idle';
 const markup=music.view().layout;
 assert.ok(markup.includes('music-step:-2'));assert.ok(markup.includes('music-step:2'));
 const values=[];music.queueVolume=(ids,value)=>values.push([ids,value]);
 await music.act('step',2);await music.act('step',-2);
 music.panel.ha.states['media_player.b_idle'].attributes.volume_level=.99;await music.act('step',2);
 music.panel.ha.states['media_player.b_idle'].attributes.volume_level=.01;await music.act('step',-2);
 assert.deepEqual(values.map(v=>v[1]),[9,5,100,0]);
 assert.ok(values.every(v=>v[0][0]==='media_player.b_idle'));
});
