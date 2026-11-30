const path = require('path');
const readline = require('readline');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const User = require('../src/models/User');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

function askEmail() {
  const prompt = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    prompt.question('Account email: ', (email) => {
      prompt.close();
      resolve(email.trim().toLowerCase());
    });
  });
}

function askPasswordHidden(promptText) {
  const stdin = process.stdin;
  const stdout = process.stdout;

  if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
    return Promise.reject(new Error('Run this utility in an interactive terminal.'));
  }

  return new Promise((resolve, reject) => {
    let password = '';

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
    };

    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Password entry cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(password);
          return;
        }
        if (character === '\u0008' || character === '\u007f') {
          password = Array.from(password).slice(0, -1).join('');
        } else if (character >= ' ') {
          password += character;
        }
      }
    };

    stdout.write(promptText);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('data', onData);
  });
}

async function main() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Run this utility in an interactive terminal.');
  }
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is not configured in backend/.env.');
  }

  const email = await askEmail();
  const password = await askPasswordHidden('New password (input hidden): ');
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  await mongoose.connect(process.env.MONGODB_URI);
  const user = await User.findOne({ email }).select('_id');
  if (!user) {
    console.log('No account was found for that email.');
    process.exitCode = 1;
    return;
  }

  const passwordHash = await User.hashPassword(password);
  const result = await User.updateOne(
    { _id: user._id },
    { $set: { password: passwordHash } },
    { timestamps: false }
  );

  if (result.matchedCount !== 1) {
    console.log('The account could not be updated.');
    process.exitCode = 1;
    return;
  }

  console.log('Password updated successfully.');
}

main()
  .catch(() => {
    console.error('Password reset utility failed. Check the email, password, and database configuration.');
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      try {
        await mongoose.disconnect();
      } catch {
        console.error('Failed to disconnect from the database.');
        process.exitCode = 1;
      }
    }
  });
