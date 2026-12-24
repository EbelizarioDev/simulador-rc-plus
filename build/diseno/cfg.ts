import {CONFIGURATION_ENTRIES} from '../../src/data/config/index'
import {stallSpeed,maxStaticThrust,weight} from '../../src/core/aircraft'
import {trimOf} from '../../tests/scenario/harness'
for(const e of CONFIGURATION_ENTRIES as any[]){const a=e.aircraft;console.log(JSON.stringify(e.configuration??e.id??a.name),'kg',a.mass.allUpMass.toFixed(3),'stall',(stallSpeed(a)*3.6).toFixed(1),'cruise',(trimOf(a).speedMs*3.6).toFixed(1),'T/W',(maxStaticThrust(a)/weight(a)).toFixed(3),'lag',a.thrust.responseTimeConstantSeconds)}
