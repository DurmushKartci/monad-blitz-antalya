import { autoBuyQuantity } from '../../src/modules/automation/domain/auto-buy-policy';
import { balancedConsumptionWh, dailyProductionWh } from '../../src/modules/simulator/domain/consumption-profile';
import { demoMarketIds } from '../../src/shared/config/demo-markets';
import { RunAutoBuy } from '../../src/modules/automation/application/run-auto-buy.usecase';
describe('GPD7 price dynamics', () => {
 it('limits autoBuy by shortfall, supply, deposit and remaining daily budget', () => {
  const input={price:1000000000000000n,maxPrice:3000000000000000n,need:2000n,supply:3000n,deposit:5000000000000000n,dailyBudget:3000000000000000n,spent:0n};
  expect(autoBuyQuantity(input)).toBe(2000n);
  expect(autoBuyQuantity({...input,supply:500n})).toBe(500n);
  expect(autoBuyQuantity({...input,deposit:1000000000000000n})).toBe(1000n);
  expect(autoBuyQuantity({...input,spent:2999999999999999n})).toBe(0n);
  expect(autoBuyQuantity({...input,price:4000000000000000n})).toBe(0n);
 });
 it('normalizes each market to 115% of production and keeps morning/evening peaks', () => {
  for(const capacity of [6,10,16]) {
   const production=dailyProductionWh(capacity);
   const demand=Array.from({length:96},(_,i)=>balancedConsumptionWh('home',i/4,production,1)).reduce((a,b)=>a+b,0);
   expect(demand/production).toBeCloseTo(1.15,2);
   expect(balancedConsumptionWh('home',2,production,1)).toBeGreaterThan(0);
   expect(balancedConsumptionWh('home',13,production,1)).toBeLessThan(Math.round(capacity*1000*0.25*0.9));
   expect(balancedConsumptionWh('home',8,production,1)).toBeGreaterThan(balancedConsumptionWh('home',2,production,1));
   expect(balancedConsumptionWh('home',19,production,1)).toBeGreaterThan(balancedConsumptionWh('home',13,production,1));
  }
  const p=dailyProductionWh(10);
  expect(balancedConsumptionWh('shop',8,p,4)).toBeCloseTo(3*balancedConsumptionWh('home',8,p,4),-1);
 });
 it('automates valid chain-address owners when rebuilding without local identity records', async () => {
  const wallet='0x'+'1'.repeat(40), get=jest.fn(async()=>null), send=jest.fn(async()=>({}));
  const values: Record<string,any>={buyRules:[1n,3000000000000000n,50000000000000000n,0n],price:1000000000000000n,outstandingShortfall:2000n,pools:[3000n],deposits:20000000000000000n,dailySpent:0n};
  const chain={getBlockNumber:async()=>1n,getBlockTimestamp:async()=>86400n,read:async(name:string)=>values[name]} as any;
  const run=new RunAutoBuy(chain,{now:()=>new Date(0)}, {get} as any,
   {connections:async()=>[{chainId:'5',marketId:'3',userId:wallet}]} as any,
   {list:async()=>[{id:'3'}],get:async()=>({chainId:'3'})} as any,{send} as any);
  await run.execute();
  expect(get).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledWith('AUTOMATION','autoBuy',[wallet,5n,2000n]);
 });
 it('uses explicit DEMO_MARKET_IDS or deployment demo defaults, never legacy markets', () => {
  expect(demoMarketIds('7,8,7', [{id:3}])).toEqual(['7','8']);
  expect(demoMarketIds(undefined,[{id:3},{id:4}])).toEqual(['3','4']);
  expect(demoMarketIds('',[{id:3}])).toEqual([]);
  expect(()=>demoMarketIds('1;2')).toThrow();
 });
 it('uses chain rule and UTC chain day despite stale DB rule and server clock', async () => {
  const values: Record<string,any>={buyRules:[1n,3000000000000000n,20000000000000000n,0n],price:1000000000000000n,outstandingShortfall:2500n,pools:[1000n],deposits:20000000000000000n,dailySpent:0n};
  const read=jest.fn(async(name:string)=>values[name]);
  const chain={getBlockNumber:async()=>1n,getBlockTimestamp:async()=>86400n*9n,read} as any;
  const send=jest.fn(async()=>({}));
  const run=new RunAutoBuy(chain,{now:()=>new Date(0)}, {get:async()=>({wallet:'0x123'})} as any,
   {connections:async()=>[{chainId:'5',marketId:'3',userId:'u',rule:{mode:'off'}}]} as any,
   {list:async()=>[{id:'3'}],get:async()=>({chainId:'3'})} as any,{send} as any);
  await run.execute();
  expect(read).toHaveBeenCalledWith('dailySpent',[5n,9n]);
  expect(send).toHaveBeenCalledWith('AUTOMATION','autoBuy',['0x123',5n,1000n]);
 });
});
