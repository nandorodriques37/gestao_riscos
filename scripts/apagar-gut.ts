// Uso: DATABASE_URL=... npx tsx scripts/apagar-gut.ts --confirmo
// Apaga tasks.g/u/t. Faça o backup das tarefas ANTES (GET /api/tasks salvo em arquivo).
import { neonSql } from '../api/_db.js';
import { apagarColunasGut } from '../api/_apagarGut.js';

if (!process.argv.includes('--confirmo')) {
  console.error('Recusado: irreversível. Rode com --confirmo depois de salvar o backup das tarefas.');
  process.exit(1);
}
const r = await apagarColunasGut(neonSql());
console.log(r.jaExecutada ? 'Já executada antes: nada a fazer.' : `Colunas g/u/t apagadas (${r.comNota} tarefas tinham nota).`);
