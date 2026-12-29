import {it,expect,vi} from 'vitest'
import {guestBoard} from './helpers.js'
it('weather cache keys include city and a failed refresh retains old successful component data',async()=>{
  const s=await guestBoard(),api=vi.spyOn(s.localApi,'widgetData')
  api.mockResolvedValueOnce({ok:true,items:[],current:{temperature_2m:12},updated:'now'})
  await s.loadWidgetData('weather',{city:'北京',latitude:39.9,longitude:116.4})
  api.mockRejectedValueOnce(new Error('service down'))
  await s.loadWidgetData('weather',{city:'北京',latitude:39.9,longitude:116.4},true)
  const one=s.widgetDataOf({payload:{widget_type:'weather',config:{city:'北京',latitude:39.9,longitude:116.4}}})
  expect(one.current.temperature_2m).toBe(12);expect(one.error).toBe('service down')
  expect(s.widgetDataOf({payload:{widget_type:'weather',config:{city:'上海'}}})).toBe(null)
})
