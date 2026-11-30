import {writeFileSync} from 'node:fs';
const pages=process.env.QUERIX_PAGES==='1';
const commit=(process.env.GITHUB_SHA||'local').slice(0,7);
// Numéro de version publié à côté du site : la page le compare au sien et se recharge si elle est périmée (cache du navigateur).
try { writeFileSync(new URL('./public/version.json', import.meta.url), JSON.stringify({v: commit})); } catch {}
export default { ...(pages?{output:'export',basePath:'/querix',trailingSlash:true}:{}), images:{unoptimized:true}, env:{NEXT_PUBLIC_COMMIT:commit} };
