import { dirname } from 'node:path';
import { mkdir } from 'node:fs/promises';
import sqlite3 from 'sqlite3';
import appConfig from '../config/index.js';

export class SQLiteDatabase {
  constructor(databasePath = appConfig.database.path) {
    this.databasePath = databasePath;
    this.connection = null;
  }

  async connect() {
    if (this.connection) {
      return this;
    }

    await mkdir(dirname(this.databasePath), { recursive: true });

    this.connection = await new Promise((resolve, reject) => {
      const db = new sqlite3.Database(this.databasePath, (error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(db);
      });
    });

    await this.run('PRAGMA foreign_keys = ON');
    return this;
  }

  async run(sql, params = []) {
    await this.connect();

    return new Promise((resolve, reject) => {
      this.connection.run(sql, params, function onRun(error) {
        if (error) {
          reject(error);
          return;
        }

        resolve({ lastID: this.lastID, changes: this.changes });
      });
    });
  }

  async get(sql, params = []) {
    await this.connect();

    return new Promise((resolve, reject) => {
      this.connection.get(sql, params, (error, row) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(row);
      });
    });
  }

  async all(sql, params = []) {
    await this.connect();

    return new Promise((resolve, reject) => {
      this.connection.all(sql, params, (error, rows) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(rows);
      });
    });
  }

  async close() {
    if (!this.connection) {
      return;
    }

    await new Promise((resolve, reject) => {
      this.connection.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });

    this.connection = null;
  }
}

export const createDatabase = (databasePath) => new SQLiteDatabase(databasePath);
