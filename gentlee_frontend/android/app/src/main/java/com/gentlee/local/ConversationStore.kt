package com.gentlee.local

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/** Single writer in the app process. In-flight rows survive a killed process. */
internal class ConversationStore(context: Context) : SQLiteOpenHelper(context, "gentlee-chat.db", null, 1) {
    override fun onConfigure(db: SQLiteDatabase) { db.setForeignKeyConstraintsEnabled(true) }
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE conversations(id TEXT PRIMARY KEY, title TEXT NOT NULL, updated INTEGER NOT NULL)")
        db.execSQL("""CREATE TABLE messages(id TEXT PRIMARY KEY, conversation TEXT NOT NULL REFERENCES
            conversations(id) ON DELETE CASCADE, role TEXT NOT NULL, content TEXT NOT NULL,
            timestamp INTEGER NOT NULL, status TEXT NOT NULL, meta TEXT NOT NULL)""")
        db.execSQL("CREATE INDEX messages_by_conversation ON messages(conversation,timestamp)")
    }
    override fun onUpgrade(db: SQLiteDatabase, old: Int, new: Int) {
        throw IllegalStateException("Unsupported conversation database version $old to $new.")
    }
    override fun onOpen(db: SQLiteDatabase) {
        super.onOpen(db)
        db.execSQL("UPDATE messages SET status='interrupted' WHERE status='running'")
    }
    private fun row(id: String, chat: String, role: String, content: String, time: Long, status: String, meta: JSONObject) =
        ContentValues().apply {
            put("id",id); put("conversation",chat); put("role",role); put("content",content)
            put("timestamp",time); put("status",status); put("meta",meta.toString())
        }
    fun begin(chat: String, turn: String, text: String, meta: JSONObject) {
        val db = writableDatabase
        val now = System.currentTimeMillis()
        db.beginTransaction()
        try {
            db.execSQL("INSERT OR IGNORE INTO conversations VALUES(?,?,?)", arrayOf(chat,text.take(50),now))
            db.insertOrThrow("messages",null,row("${turn}_user",chat,"user",text,now,"complete",meta))
            db.insertOrThrow("messages",null,row("${turn}_assistant",chat,"assistant","",now,"running",meta))
            db.execSQL("UPDATE conversations SET updated=? WHERE id=?",arrayOf(now,chat))
            db.setTransactionSuccessful()
        } finally { db.endTransaction() }
    }
    fun update(turn: String, text: String, status: String, meta: JSONObject) {
        val changed = writableDatabase.update("messages",ContentValues().apply {
            put("content",text); put("status",status); put("meta",meta.toString())
        },"id=? AND status='running'", arrayOf("${turn}_assistant"))
        check(changed == 1) { "Could not save the reply." }
    }
    fun messages(chat: String, recent: Boolean = false): JSONArray {
        val items = JSONArray()
        val query = if (recent) """SELECT * FROM (SELECT rowid AS seq,* FROM messages
            WHERE conversation=? ORDER BY rowid DESC LIMIT 22) ORDER BY seq"""
        else "SELECT * FROM messages WHERE conversation=? ORDER BY rowid"
        readableDatabase.rawQuery(query, arrayOf(chat)).use { c ->
            fun field(key: String) = c.getString(c.getColumnIndexOrThrow(key))
            while (c.moveToNext()) items.put(JSONObject(field("meta")).apply {
                for (key in listOf("id","role","content","status")) put(key,field(key))
                put("timestamp",c.getLong(c.getColumnIndexOrThrow("timestamp")))
            })
        }
        return items
    }
    fun history(): JSONArray {
        val items = JSONArray()
        val today = java.time.LocalDate.now()
        readableDatabase.rawQuery("SELECT id,title,updated FROM conversations ORDER BY updated DESC",null).use { c ->
            while (c.moveToNext()) items.put(JSONObject().apply {
                val timestamp = c.getLong(2)
                val date = java.time.Instant.ofEpochMilli(timestamp).atZone(java.time.ZoneId.systemDefault()).toLocalDate()
                val days = java.time.temporal.ChronoUnit.DAYS.between(date,today)
                val group = when { days <= 0L -> "Today"; days == 1L -> "Yesterday"; days < 7L -> "Previous 7 days"; else -> "Older" }
                put("id",c.getString(0)); put("title",c.getString(1)); put("timestamp",timestamp); put("dateGroup",group)
            })
        }
        return items
    }
    fun delete(chat: String) { writableDatabase.delete("conversations","id=?",arrayOf(chat)) }
}
