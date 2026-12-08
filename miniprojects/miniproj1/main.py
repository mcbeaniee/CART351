import json
from dotenv import load_dotenv
import os
import random
import requests
from flask import Flask,render_template,request,jsonify
from flask_pymongo import PyMongo

load_dotenv()  # Load variables from .env and .flaskenv
app = Flask(__name__)
db_user = os.getenv('MONGODB_USERNAME')
db_pass = os.getenv('MONGODB_PASSWORD')
print(db_user)
uri = os.getenv("MONGODB_URI")
db_name = os.getenv('DATABASE_NAME')
random_users = os.getenv('RANDOM_USER_API')
uri = uri+f"/{db_name}?retryWrites=true&w=majority"
usersUrl = "https://api.api-ninjas.com/v2/randomuser"
# set a config var
app.config["MONGO_URI"] = uri
mongo = PyMongo(app)

# user info arrays 
names = []

# load users json
users_col = mongo.db.terminalData

# function to load users json for editing and reading (from os)
""" def loadUsers():
if not os.path.exists(userFile):
return {'users':{}}

with open(userFile, 'r') as u:
return json.load(u)

# function to update/change users json (added indent because every time json file was updated it would be one long string)
def saveUsers(data):
os.makedirs(os.path.dirname(userFile), exist_ok=True) # this line is ripped from somewhere, i did not know how to do this innately. NOT AI!

with open(userFile, "w") as u:
json.dump(data,u,indent=4) """

# fetches data from api to create a user with.
# DISCLAIMER! this part of the code has been AI-assisted, as I've never worked with APIs wasn't taught explicitly before and I was under a time crunch.
# code still written by me but with the kinks ironed out by some clanker code.
def fetch_random_users(count=1):
    collected = []
    while len(collected) < count:
        batch_size = min(30, count - len(collected))
        res = requests.get(
            usersUrl,
            params={"count": batch_size},
            headers={"X-Api-Key": random_users},
        )
        data = res.json()
        collected.extend(data if isinstance(data, list) else [data])
    return collected[:count]

# creates random user using API functions.
def format_profile_from_api(api_user, override_username=None):
    return {
        "username": override_username or api_user["username"],
        "full_name": api_user["name"],
        "date_of_birth": api_user["dob"],
        "coordinates": {
            "lat": api_user["latitude"],
            "lon": api_user["longitude"],
        },
        "job": api_user["job"],
        "gender": api_user["gender"],
        "ip": api_user["ipv4"],
    }

# injects 1000 of those users into the mongo database
def inject_random_users():
    raw_users = fetch_random_users(1000)
    docs = []
    for raw in raw_users:
        profile = format_profile_from_api(raw)
        profile["password"] = raw["password"]
        profile["notes"] = []
        docs.append(profile)
    users_col.insert_many(docs)
    return len(docs)

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/terminal", methods=["POST"])
def terminal():
    request_data = request.get_json()
    action = request_data.get("action")
    username = request_data.get("username")

    # 1. USER CREATE action, requests data from DB and adds random data from API
    if action == "create_user":
        password = request_data.get("password")
        #inject profile data from API
        api_user = fetch_random_users(1)[0]
        profile = format_profile_from_api(api_user, override_username=username)
        profile["password"] = password
        profile["notes"] = []
        # pass new data to user json using saveUsers function
        users_col.insert_one(profile)
        # return message to be displayed in the output by js
        return f'User <span class="command">{username}</span> registered and logged in.'

    # 2. NOTECREATE action, requests data from DB and creates a note in the user profile from the input
    if action == "create_note":
        notes_title = request_data.get("title")
        notes_content = request_data.get("content")
        # check if note content or title is empty
        if not notes_title or not notes_content:
            return "Note cannot be empty or have no title."
        # append new note from input to user's file and save the file
        users_col.update_one(
            {"username": username},
            {"$push": {"notes": {"title": notes_title, "content": notes_content}}},
        )
        # return success message to awaiting js script
        return f'Note "{notes_title}" successfully created.'

    # 3. LISTUSERNAMES action, list usernames (usernames only)
    if action == "list_users":
            docs = users_col.find({}, {"_id": 0, "username": 1})
            return jsonify({"users": [d["username"] for d in docs]})

    # 4. LOGIN action (you know what this does)
    if action == "login":
        password = request_data.get("password")
        user = users_col.find_one({"username": username})
        if not user:
            return jsonify({"ok": False, "error": "not_found"})
        if user["password"] != password:
            return jsonify({"ok": False, "error": "bad_password"})
        return jsonify({"ok": True, "username": username})

    # 5. NOTEDELETE action, deletes notes at user discretion.
    if action == "delete_note":
        notes_title = request_data.get("title")
        users_col.update_one(
            {"username": username},
            {"$pull": {"notes": {"title": notes_title}}},
        )
        return jsonify({"ok": True, "message": f"Note '{notes_title}' in user '{username}' deleted."})

    # 6. SEARCHUSER, shows and reveals information on a specific user.
    if action == "search_user":
        target_username = request_data.get("target_username")
        if target_username == username:
            return jsonify({"ok": False, "error": "You cannot search for yourself."})
        user_doc = users_col.find_one(
            {"username": target_username},
            {"_id": 0, "password": 0, "notes": 0, "data": 0},
        )
        if not user_doc:
            return jsonify({"ok": False, "error": f"User '{target_username}' not found."})
        return jsonify({"ok": True, "user": user_doc})

    # 7. DELETEUSER action, deletes a user provided you know their password. 
    if action == "delete_user":
            password = request_data.get("password")
            user = users_col.find_one({"username": username})
            if not user:
                return jsonify({"ok": False, "error": "not_found"})
            if user["password"] != password:
                return jsonify({"ok": False, "error": "bad_password"})
            users_col.delete_one({"username": username})
            return jsonify({"ok": True})

    # 8: lists notes
    if action == "list_notes":
        user = users_col.find_one({"username": username}, {"_id": 0, "notes": 1})
        return jsonify({"notes": user["notes"]})

    if action == "seed_users":
        inject_random_users()
        return jsonify({"ok": True, "message": "Seeded users into MongoDB."})
    
if __name__ == "__main__":
    app.run(debug=True)
