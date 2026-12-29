import WeatherTile from './WeatherTile.vue'
import WeatherSettings from './WeatherSettings.vue'
import { openWidgetSettings } from '../../store.js'
export default { type: 'weather', label: '天气', desc: '手动选择城市，当前天气与三天预报', category: '生活', order: 40, sizes: [{w:1,h:1,label:'1×1'},{w:2,h:2,label:'2×2'}], defaults: {city:'',latitude:'',longitude:''}, fields: [{key:'city',label:'已选城市',type:'text'},{key:'latitude',label:'纬度',type:'text'},{key:'longitude',label:'经度',type:'text'}], settingsComponent: WeatherSettings, component: WeatherTile, onOpen: (tile) => openWidgetSettings(tile.id) }
