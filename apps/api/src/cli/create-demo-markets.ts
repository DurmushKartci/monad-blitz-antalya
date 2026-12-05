import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { AppModule } from '../app.module';
import { CHAIN_GATEWAY } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { sharedFile } from '../shared/chain/abi';
import { required } from '../shared/config/app-config';
import { dailyProductionWh } from '../modules/simulator/domain/consumption-profile';
async function main() {
 process.env.DEMO_AUTOSTART='false';
 const app=await NestFactory.createApplicationContext(AppModule,{logger:['error']});
 try {
 const chain=app.get<ViemChainGateway>(CHAIN_GATEWAY), path=sharedFile('deployment.json')!;
 const deployment=JSON.parse(readFileSync(path,'utf8'));
 deployment.demoMarkets ||= [];
 for(const [index,name] of ['Güneşli Konut Sitesi','Antalya OSB'].entries()) {
 if(deployment.demoMarkets[index]) continue;
 await new Promise(r=>setTimeout(r,1000));
 // A typical daylight window: 30 of the 56 daylight slots, 80% sold.
 const refSupplyWh=Math.round(dailyProductionWh(index===0?10:6)*0.8*30/56);
 const tx=await chain.write(required('FUNDER_PRIVATE_KEY') as `0x${string}`,'createMarket',[name,index===0?0:3,1000000000000000n,BigInt(refSupplyWh),300000000000000n,3000000000000000n]);
 const event=tx.events.find(e=>e.eventName==='MarketCreated')!;
 deployment.demoMarkets[index]={id:Number(event.args.marketId),name,refSupplyWh,txHash:tx.tx.hash};
 writeFileSync(path,JSON.stringify(deployment,null,2)+'\n');
 console.log(JSON.stringify(deployment.demoMarkets[index]));
 }
 const markets = [];
 for (const m of deployment.demoMarkets) {
  const fields = await chain.marketFields(BigInt(m.id));
  markets.push({ ...m, kind: Number(fields.kind) });
 }
 const previous = existsSync('apps/api/evidence/gpd7-markets.json') ? JSON.parse(readFileSync('apps/api/evidence/gpd7-markets.json','utf8')) : { transactions: [] };
 writeFileSync('apps/api/evidence/gpd7-markets.json',JSON.stringify({ markets, transactions: [...previous.transactions, ...chain.spending.transactions] },null,2));
 }finally {await app.close();}
}
void main().catch((e:any)=>{console.error('Demo market failed: '+(e.code||e.name));process.exitCode=1;});
