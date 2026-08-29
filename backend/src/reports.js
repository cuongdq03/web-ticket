import {db} from './db.js';
export function overview(req,res){
 const assets=db.prepare('SELECT category,COUNT(*) count FROM assets GROUP BY category ORDER BY count DESC').all();
 const status=db.prepare('SELECT status,COUNT(*) count FROM assets GROUP BY status').all();
 const tickets=db.prepare('SELECT status,COUNT(*) count FROM tickets GROUP BY status').all();
 const stock=db.prepare('SELECT COUNT(*) total,SUM(CASE WHEN quantity<=min_quantity THEN 1 ELSE 0 END) low_stock FROM stock_items').get();
 const licenses=db.prepare("SELECT COUNT(*) total,SUM(CASE WHEN status IN ('EXPIRING','EXPIRED') THEN 1 ELSE 0 END) attention FROM licenses").get();
 res.json({assets,status,tickets,stock,licenses})
}
