import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
export class Store {
  constructor(path='data/runtime.sqlite') {
    mkdirSync(dirname(path),{recursive:true}); this.db=new DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS jobs (id INTEGER PRIMARY KEY, key TEXT UNIQUE, kind TEXT, payload TEXT, status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0, next INTEGER DEFAULT 0, error TEXT);
      CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT);
      UPDATE jobs SET status='uncertain', error='Process stopped during provider call. Check delivery before retrying.' WHERE status='running';`);
  }
  enqueue(key,kind,payload) { this.db.prepare('INSERT OR IGNORE INTO jobs(key,kind,payload) VALUES(?,?,?)').run(key,kind,JSON.stringify(payload)); }
  get(key) {const row=this.db.prepare('SELECT value FROM cache WHERE key=?').get(key); return row?JSON.parse(row.value):null;}
  set(key,value) {this.db.prepare('INSERT OR REPLACE INTO cache(key,value) VALUES(?,?)').run(key,JSON.stringify(value));}
  jobs() {return this.db.prepare('SELECT id,key,kind,status,attempts,error FROM jobs ORDER BY id DESC LIMIT 100').all();}
  async drain(provider) {
    if(this.busy) return; this.busy=true;
    try {
      const jobs=this.db.prepare("SELECT * FROM jobs WHERE status='pending' AND next<=? ORDER BY id LIMIT 10").all(Date.now());
      for(const job of jobs) {
        this.db.prepare("UPDATE jobs SET status='running', attempts=attempts+1 WHERE id=?").run(job.id);
        try {await provider[job.kind](JSON.parse(job.payload)); this.db.prepare("UPDATE jobs SET status='sent',error=NULL WHERE id=?").run(job.id);}
        catch(error) {
          // Delivery may have succeeded before a timeout: require review instead of sending twice.
          this.db.prepare("UPDATE jobs SET status='failed',error=? WHERE id=?").run(error.message,job.id);
        }
      }
    } finally {this.busy=false;}
  }
}
