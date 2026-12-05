import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CHAIN_GATEWAY } from '../shared/chain/chain-gateway.port';
import { ViemChainGateway } from '../shared/chain/viem-chain.gateway';
import { contractErrorName } from '../shared/chain/contract-errors';
import { DataSource } from 'typeorm';
import { ConnectionEntity } from '../modules/asset/infrastructure/connection.orm-entity';
import { UserEntity } from '../modules/identity/infrastructure/user.orm-entity';
import { autoBuyQuantity } from '../modules/automation/domain/auto-buy-policy';
async function main() {
 process.env.DEMO_AUTOSTART='false';
 const app=await NestFactory.createApplicationContext(AppModule,{logger:['error']});
 try {
 const chain=app.get<ViemChainGateway>(CHAIN_GATEWAY), db=app.get(DataSource);
 const automation=await chain.read('automation');
 const day=(await chain.client.getBlock()).timestamp/86400n;
 for(const conn of await db.getRepository(ConnectionEntity).find()) {
 const user=await db.getRepository(UserEntity).findOneByOrFail({id:conn.userId});
 const [mode,maxPrice,dailyBudget,target]=await chain.read('buyRules',[BigInt(conn.id)]);
 const price=await chain.read('price',[BigInt(conn.marketId)]), pool=await chain.read('pools',[BigInt(conn.marketId)]);
 const shortfall=await chain.read('outstandingShortfall',[BigInt(conn.id)]), deposit=await chain.read('deposits',[user.wallet]);
 const spent=await chain.read('dailySpent',[BigInt(conn.id),day]);
 const need=Number(mode)===1?shortfall:target-await chain.read('dailyBoughtWh',[BigInt(conn.id),day]);
 const q=autoBuyQuantity({price,maxPrice,need,supply:pool[0],deposit,dailyBudget,spent});
 let result='SKIP_ZERO';
 try {
 const args=[user.wallet,BigInt(conn.id),q > 0n ? q : 1n];
 const request=await chain.client.simulateContract({address:chain.address,abi:chain.abi,functionName:'autoBuy',args,account:automation});
 const gas=await chain.client.estimateContractGas({...request.request,account:automation});
 result=`SIMULATION_OK gas=${gas}`;
 } catch(e:any) {result=contractErrorName(e)||e.cause?.name||e.name; /* No RPC payload or signer data. */ }
 await new Promise(r=>setTimeout(r,800));
 console.log(JSON.stringify({connection:conn.id,market:conn.marketId,mode:Number(mode),price:String(price),shortfall:String(shortfall),deposit:String(deposit),budget:String(dailyBudget),spent:String(spent),quantity:String(q),result}));
 }
 console.log(JSON.stringify({automation,configuredMeter:chain.meterAddress(),balance:String(await chain.getBalance(automation))}));
 }finally{await app.close();}
}
void main().catch((e:any)=>{console.error('Diagnostic failed: '+(contractErrorName(e)||e.cause?.name||e.name));process.exitCode=1;});
