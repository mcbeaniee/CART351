const content = document.querySelector('#commandInput');
import data from '../assets/commands.json' with { type: 'json' };
// import userData from '../assets/users.json' with {type: 'json'};

// stores json data for users and commands
const userCommands = data.userCommandMessages;
const commands = data.menuCommandMessages;

// track current user and terminal mode for multi-step commands
let currentUser = null;
let terminalMode = null;

// updates system prompt label
function updatePrompt() {
  const label = document.getElementById('prompt-label');
  label.textContent = `${currentUser || 'system'}@terminal:~$`;
}

// temporary data for multi-step commands
let tempLoginData = {};
let tempCreateData = {};
let tempNoteData = {};
let tempDeleteData = {};

// simulate enter key input submit, runs commands and resets input data
content.addEventListener('keydown', keypressHandler);

// show welcome command and update pip on load
window.addEventListener('DOMContentLoaded', () => {
  updatePrompt();
  displayCommand('welcome');
});

async function postTerminal(payload) {
    const res = await fetch('/terminal', {
        method: 'POST',
        // wouldn't work without this header, for whatever reason
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });
    return res;
}

// resets the multi-step commands. 
function resetMultiStepState() {
    terminalMode = null;
    tempLoginData = {};
    tempCreateData = {};
    tempNoteData = {};
    tempDeleteData = {};
}
// echoes command in terminal
function echoCommand(rawCommand) {
    const output = document.getElementById('output');
    const line = document.createElement('div');
    line.className = 'command-echo';
    line.textContent = `${currentUser || 'system'}@terminal:~$ ${rawCommand}`;
    output.appendChild(line);
}

async function keypressHandler(event) {
    if (event.key !== 'Enter') return;
    // command from input, trimmed. if notthing, advance terminal
    const command = content.value.trim();
    if (!command) return;
    content.value = '';

    // runs user commands depending on if the terminal mode (for multi-step commands) is null or not
    if (terminalMode) {
        if (terminalMode.startsWith('LOGIN')) {
            await handleUserLogin(command);
        } else if (terminalMode.startsWith('CREATE')) {
            await handleUserCreate(command);
        } else if (terminalMode === 'NOTETITLE' || terminalMode === 'NOTE1') {
            await handleNoteCreate(command);
        } else if (terminalMode.startsWith('NOTEDELETE')) {
            await handleNoteDelete(command);
        } else if (terminalMode.startsWith('DELETEUSER')) {
            await handleUserDelete(command);
        } else if (terminalMode === 'SEARCHUSER') {
            await handleUserSearch(command);
        }
        return;
    }
    echoCommand(command);
    // switch states for each command (better than if/else chains lol)
    // sets up terminalMode for login, create, and note functions
    switch (command) {
        case 'user login':
            if (currentUser) {
                displayOutput(`You are already logged into ${currentUser}.`);
            } else {
                terminalMode = 'LOGIN';
                displayCommand(command);
                displayOutput('<span>Enter username: </span>');
            }
            break;

        // resets all states on user logout
        case 'user logout':
            resetMultiStepState();
            currentUser = null;
            updatePrompt();
            displayCommand(command);
            displayOutput('Logged out.');
            break;

        // prompts terminalMode for user creation
        case 'user create':
            terminalMode = 'CREATE';
            displayCommand(command);
            displayOutput('<span>Enter new username (or "abort"): </span>');
            break;

        case 'notes create':
            if (!currentUser) {
                displayOutput('Notes may only be created if you are logged in. Log in with <span class="command">user login</span> command.');
            } else {
                terminalMode = 'NOTETITLE';
                displayCommand(command);
                displayOutput('<span>Enter note title: </span>');
            }
            break;

        case 'notes delete':
            if (!currentUser) {
                displayOutput('Not logged in. Log in with <span class="command">user login</span> command to delete notes.');
            } else {
                terminalMode = 'NOTEDELETE1';
                displayCommand(command);
                displayOutput('<span>Enter title of note to delete: </span>');
            }
            break;

        case 'notes list':
            if (!currentUser) {
                displayOutput('Not logged in. Log in with <span class="command">user login</span> command to view notes.');
            } else {
                displayCommand(command);
                try {
                    const res = await postTerminal({
                        action: 'list_notes',
                        username: currentUser
                    });
                    if (!res.ok) {
                        displayOutput(`<span>Error: ${await res.text()}</span>`);
                        return;
                    }
                    const { notes = [] } = await res.json();
                    displayOutput(
                        notes.length > 0
                            ? notes.map(note => `<span class='command'>${note.title}</span><br><span>${note.content}</span>`).join('<br>')
                            : 'No notes found.'
                    );
                } catch (err) {
                    console.error(err);
                    displayOutput('Server error.');
                }
            }
            break;

        case 'user list':
            displayCommand(command);
            try {
                const res = await postTerminal({ action: 'list_users' });
                if (!res.ok) {
                    displayOutput(`<span>Error: ${await res.text()}</span>`);
                    return;
                }
                const { users = [] } = await res.json();
                displayOutput(
                    users.length > 0
                        ? users.map(username => `<span class='command'>${username}</span>`).join('<br>')
                        : 'No users found.'
                );
            } catch (err) {
                console.error(err);
                displayOutput('Server error.');
            }
            break;

        case 'user delete':
            if (!currentUser) {
                displayCommand(command);
                terminalMode = 'DELETEUSER1';
                displayOutput('<span>Enter username to delete: </span>');
            } else {
                displayOutput('You cannot delete a user while logged in. Log out with <span class="command">user logout</span> command.');
            }
            break;

        case 'user search':
            if (!currentUser) {
                displayOutput('You must be logged in to use <span class="command">user search</span>.');
            } else {
                terminalMode = 'SEARCHUSER';
                displayCommand(command);
                displayOutput('<span>Enter username to search: </span>');
            }
            break;

        default:
            displayCommand(command);
    }
    }     

// Search JSON file for commands depending on the input and display them using displayOutput
function displayCommand(command) {
    const commandRepeat = `<span class='command'>${command}: </span><br>`;

    // Check if the command is in the list of commands
    if (commands.some(cmd => cmd.name === command) && !currentUser) {
        const cmd = commands.find(cmd => cmd.name === command);
        displayOutput(commandRepeat + cmd.content);
    }
    // Check for Usercommands
    else if (userCommands.some(cmd => cmd.name === command)) {
        const cmd = userCommands.find(cmd => cmd.name === command);
        displayOutput(commandRepeat + cmd.content);
    } else {
        displayOutput(`Command not found: ${command}`);
    }
}

// multi-step command that checks users json for matching users and passwords once user is selected
async function handleUserLogin(input) {
    if (terminalMode === 'LOGIN') {
        // save temp data to use for password lookup
        tempLoginData.username = input;
        terminalMode = 'LOGIN1';
        displayOutput('<span>Enter user password: </span>');
        return;
    }

    if (terminalMode === 'LOGIN1') {
        try {
            const res = await postTerminal({
                action: 'login',
                username: tempLoginData.username,
                password: input
            });

            if (!res.ok) {
                displayOutput(`<span>Error: ${await res.text()}</span>`);
                resetMultiStepState();
                return;
            }

            const result = await res.json();
            if (result.ok) {
                currentUser = result.username;
                updatePrompt();
                displayOutput(`Now logged into <span>${currentUser}!</span>`);
            }
            // if user is not found, reset mode and prompt user create command
            else if (result.error === 'not_found') {
                displayOutput(`User '${tempLoginData.username}' not found. Did you want to use <span class="command">user create</span>?`);
            }
            // if password is incorrect, allow a retry
            else {
                displayOutput('Password incorrect.  ');
            }
        } catch (err) {
            console.error(err);
            displayOutput('Server error.');
        }

        resetMultiStepState();
    }
}

async function handleUserDelete(input) {
    if (terminalMode === 'DELETEUSER1') {
        tempDeleteData.username = input;
        tempDeleteData.password = null;
        displayOutput(`Are you sure you want to delete user '${tempDeleteData.username}'? (y/n)`);
        terminalMode = 'DELETEUSER2';
        return;
    }

    if (terminalMode === 'DELETEUSER2') {
        if (input.toLowerCase() === 'y') {
            terminalMode = 'DELETEUSER3';
            displayOutput(`Enter password for user ${tempDeleteData.username}:`);
        } else {
            displayOutput('User deletion aborted.');
            resetMultiStepState();
        }
        return;
    }

    if (terminalMode === 'DELETEUSER3') {
        try {
            const res = await postTerminal({
                action: 'delete_user',
                username: tempDeleteData.username,
                password: input
            });

            if (!res.ok) {
                displayOutput(`<span>Error: ${await res.text()}</span>`);
                resetMultiStepState();
                return;
            }

            const result = await res.json();
            if (result.ok) {
                displayOutput(`User '${tempDeleteData.username}' deleted.`);
            } else if (result.error === 'not_found') {
                displayOutput(`User '${tempDeleteData.username}' not found.`);
            }
            // if password is incorrect, allow a retry
            else {
                displayOutput('Password incorrect.');
            }
        } catch (err) {
            console.error(err);
            displayOutput('Server error.');
        }

        resetMultiStepState();
    }
}

// async function (due to file changese) that fetches the route actions of main.py to append new users using inputs
async function handleUserCreate(input) {
    if (input === 'abort') {
        displayOutput("<span class='command'>user create</span> command aborted.");
        resetMultiStepState();
        return;
    }

    if (terminalMode === 'CREATE') {
        // saves input for temp data, as all data will be passed to the python only once a password is chosen
        tempCreateData.username = input;
        terminalMode = 'CREATE1';
        displayOutput('<span>Create user password: </span>');
        return;
    }

    if (terminalMode === 'CREATE1') {
        tempCreateData.password = input;

        // fetch terminal route and try create_user action with username and password (note data is blank and created in the python route)
        try {
            const res = await postTerminal({
                action: 'create_user',
                username: tempCreateData.username,
                password: tempCreateData.password
            });

            // non-server error handler
            if (!res.ok) {
                const errorText = await res.text();
                displayOutput(`<span>Error: ${errorText}</span>`);
                resetMultiStepState();
                return;
            }

            // pull success message from response and output it
            const successMessage = await res.text();
            currentUser = tempCreateData.username;
            updatePrompt();
            displayOutput(successMessage);
        }
        // server error handler
        catch (err) {
            console.log(err);
            displayOutput('Server error.');
        }

        // reset modes after sending data to json
        resetMultiStepState();
    }
}

async function handleNoteCreate(input) {
    if (terminalMode === 'NOTETITLE') {
        tempNoteData.title = input;
        terminalMode = 'NOTE1';
        displayOutput('Enter note content:');
        return;
    }

    if (terminalMode === 'NOTE1') {
        tempNoteData.content = input;

        try {
            const res = await postTerminal({
                action: 'create_note',
                username: currentUser,
                title: tempNoteData.title,
                content: tempNoteData.content
            });

            // non-server error handler
            if (!res.ok) {
                const errorText = await res.text();
                displayOutput(`<span>Error: ${errorText}</span>`);
                resetMultiStepState();
                return;
            }

            // pull success message from response and output it
            const successMessage = await res.text();
            displayOutput(successMessage);
        }
        // server error handler
        catch (err) {
            console.log(err);
            displayOutput('Server error.');
        }

        // reset modes after sending data to json
        resetMultiStepState();
    }
}

async function handleNoteDelete(input) {
    if (terminalMode === 'NOTEDELETE1') {
        tempNoteData.title = input;
        terminalMode = 'NOTEDELETE2';
        displayOutput(`Are you sure you want to delete note '${tempNoteData.title}'? (y/n)`);
        return;
    }

    if (terminalMode === 'NOTEDELETE2') {
        if (input.toLowerCase() !== 'y') {
            displayOutput('Note deletion aborted.');
            resetMultiStepState();
            return;
        }

        try {
            const res = await postTerminal({
                action: 'delete_note',
                username: currentUser,
                title: tempNoteData.title
            });

            if (!res.ok) {
                displayOutput(`<span>Error: ${await res.text()}</span>`);
                resetMultiStepState();
                return;
            }

            const result = await res.json();
            displayOutput(result.message);
        } catch (err) {
            console.error(err);
            displayOutput('Server error.');
        }

        // reset modes after sending data to json
        resetMultiStepState();
    }
}

async function handleUserSearch(input) {
    if (terminalMode === 'SEARCHUSER') {
        if (input === currentUser) {
            displayOutput('You cannot search for yourself.');
            resetMultiStepState();
            return;
        }

        try {
            const res = await postTerminal({
                action: 'search_user',
                username: currentUser,
                target_username: input
            });

            if (!res.ok) {
                displayOutput(`<span>Error: ${await res.text()}</span>`);
                resetMultiStepState();
                return;
            }

            const result = await res.json();
            if (!result.ok) {
                displayOutput(result.error);
                resetMultiStepState();
                return;
            }

            const u = result.user;
            const coordsText = u.coordinates
                ? `${u.coordinates.lat}, ${u.coordinates.lon}`
                : 'N/A';

            displayOutput(
                `<span class='command'>Username:</span> ${u.username}<br>` +
                `<span class='command'>Full Name:</span> ${u.full_name}<br>` +
                `<span class='command'>Date of Birth:</span> ${u.date_of_birth}<br>` +
                `<span class='command'>Coordinates:</span> ${coordsText}<br>` +
                `<span class='command'>Job:</span> ${u.job}<br>` +
                `<span class='command'>Gender:</span> ${u.gender}<br>` +
                `<span class='command'>IP:</span> ${u.ip}`
            );
        } catch (err) {
            console.error(err);
            displayOutput('Server error.');
        }

        resetMultiStepState();
    }
}

// get document element for terminal and add inputs to it
function displayOutput(output) {
    const outputElement = document.createElement('p');
    outputElement.innerHTML = output;
    document.getElementById('output').appendChild(outputElement);
}
