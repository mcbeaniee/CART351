from flask import Flask, render_template, request

from flask_socketio import SocketIO, send, emit, join_room, leave_room

app = Flask(__name__)
#needed for sockets
app.config['SECRET_KEY'] = 'your_secret_key'
socketio = SocketIO(app)


@app.route('/')
def index():
     return render_template('socketTest.html')

users = {} #for maintaining the users
#handle new connection
@socketio.on('connect')
def connectFunction ():
     app.logger.info(request.sid)

socketio.run(app, debug=True)