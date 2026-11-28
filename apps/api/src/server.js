import express from 'express';import cors from 'cors';import helmet from 'helmet';
const app=express();app.use(helmet());app.use(cors({origin:process.env.ALLOWED_ORIGIN?.split(',')||false}));app.use(express.json({limit:'32kb'}));
app.get('/health',(_req,res)=>res.json({ok:true,service:'lio-pay-api',mode:'starter'}));
app.get('/api/v1',(_req,res)=>res.json({name:'LIO PAY API',version:'0.1.0',status:'starter',message:'Authentication, ledger and provider integrations are not configured.'}));
app.use((_req,res)=>res.status(404).json({error:'not_found'}));
const port=Number(process.env.PORT||4000);app.listen(port,()=>console.log(`LIO PAY API listening on ${port}`));
