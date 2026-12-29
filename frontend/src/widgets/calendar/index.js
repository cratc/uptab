import CalendarTile from './CalendarTile.vue'
import CalendarWindow from './CalendarWindow.vue'
import { state } from '../../store.js'
export default {type:'calendar',label:'日历',desc:'月历、农历和当天待办',category:'生活',order:50,sizes:[{w:1,h:1,label:'1×1'},{w:2,h:2,label:'2×2'}],defaults:{},fields:[],component:CalendarTile,window:CalendarWindow,onOpen:(tile)=>{state.dailyWindow={type:'calendar',id:tile.id}}}
