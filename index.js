require('dotenv').config();

const { GoogleGenAI } = require("@google/genai");
const Groq = require("groq-sdk");
const OpenAI = require("openai");

const fs = require("fs");

async function main() {
    const inquirer = (await import('inquirer')).default;
    const chalk = (await import('chalk')).default;

    const googleAi = new GoogleGenAI(process.env.GEMINI_API_KEY);
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
    const kimi = new OpenAI({
      baseURL: "https://router.huggingface.co/v1",
      apiKey: process.env.KIMI_API_KEY,
    });

    const availableModels = [
      "gemini-2.5-flash",
      "gemini-2.5-pro",
      "llama-3.1-8b-instant",
      "Kimi-K2-Thinking:novita"
    ];

    async function generateContent(model, prompt) {
        if (model.includes("llama")) {
            const response = await groq.chat.completions.create({
                model: model,
                messages: [{ role: "user", content: prompt }],
            });
            return response.choices[0].message.content;
        } else if (model.includes("Kimi")) {
            const response = await kimi.chat.completions.create({
                model: `moonshotai/${model}`,
                messages: [
                    {
                        role: "user",
                        content: prompt,
                    },
                ],
            });
            return response.choices[0].message.content;
        } else {
            const response = await googleAi.models.generateContent({
                model: `models/${model}`,
                contents: prompt,
            });
            return response.text;
        }
    }

    async function generateExampleContent() {
      try {
        const response = await kimi.chat.completions.create({
          model: `moonshotai/Kimi-K2-Thinking:novita`,
          messages: [
            {
              role: "user",
              content: "How are you?",
            },
          ],
        });
   
        console.log("Example Content Generation:");
        console.log(response.choices[0].message.content);
      } catch (error) {
        console.error("Error generating example content:", error);
        return;
      }
    }

    async function run() {
      console.log(chalk.blue.bold("Welcome to the AI Debate Club!"));

      if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === "YOUR_API_KEY") {
        console.error(chalk.red("Please set your Google API_KEY in a .env file."));
        process.exit(1);
      }

      if (!process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "YOUR_GROQ_API_KEY") {
        console.error(chalk.red("Please set your Groq API_KEY in a .env file."));
        process.exit(1);
      }

      if (!process.env.KIMI_API_KEY || process.env.KIMI_API_KEY === "YOUR_API_KEY") {
        console.error(chalk.red("Please set your Kimi API_KEY in a .env file."));
        process.exit(1);
      }

      const { choice } = await inquirer.prompt([
        {
          type: 'list',
          name: 'choice',
          message: 'What would you like to do?',
          choices: [
            'Start AI Debate Club',
            'Run Example Content Generation',
            'Exit'
          ],
        },
      ]);

      if (choice === 'Run Example Content Generation') {
        await generateExampleContent();
        console.log(chalk.green("\nThank you for using the AI Debate Club!"));
        process.exit(0);
      } else if (choice === 'Exit') {
        console.log(chalk.green("\nThank you for using the AI Debate Club!"));
        process.exit(0);
      }

      console.log(chalk.cyan("\nYou can set up a debate between two AIs on a topic of your choice."));
      console.log(chalk.cyan("--------------------------------------------------\n"));

      const answers = await inquirer.prompt([
        {
          type: 'list',
          name: 'model1',
          message: 'Choose a model for AI One:',
          choices: availableModels,
        },
        {
          type: 'list',
          name: 'model2',
          message: 'Choose a model for AI Two:',
          choices: availableModels,
        },
        {
          type: 'input',
          name: 'personality1',
          message: 'Enter personality for AI One:',
          default: 'Neutral',
        },
        {
          type: 'input',
          name: 'personality2',
          message: 'Enter personality for AI Two:',
          default: 'Neutral',
        },
        {
          type: 'input',
          name: 'topic',
          message: 'Enter the debate topic:',
          default: 'Is social media beneficial for society?',
        },
        {
          type: 'input',
          name: 'rounds',
          message: 'Enter the number of rounds:',
          default: '3',
          validate: (value) => {
            const num = parseInt(value);
            return !isNaN(num) && num > 0 ? true : 'Please enter a positive number.';
          },
        },
        {
          type: 'input',
          name: 'wordLimit',
          message: 'Enter a word limit for each response (optional, press Enter to skip):',
          validate: (value) => {
              if (value === '') return true;
              const num = parseInt(value);
              return !isNaN(num) && num > 0 ? true : 'Please enter a positive number.';
          },
        }
      ]);

      const { model1, model2, personality1, personality2, topic, rounds, wordLimit } = answers;
      const numRounds = parseInt(rounds);

      console.log(chalk.yellow(`\nTopic: ${topic}\n`));

      let argumentA = `The topic is: ${topic}. Your personality is: ${personality1}. Take a stance and start the argument.`;
      if (wordLimit) argumentA += ` Keep your response under ${wordLimit} words.`;

      let argumentB = "";
      let debateHistory = `Topic: ${topic}\n\n`;

      for (let i = 0; i < numRounds; i++) {

        const textA = await generateContent(model1, argumentA);
        
        console.log(chalk.blue(`AI One (${model1} / ${personality1}):`));
        console.log(textA);
        debateHistory += `AI One:\n${textA}\n\n`;

        await new Promise(resolve => setTimeout(resolve, 5000));

        argumentB = `The topic is: ${topic}. Your personality is: ${personality2}. Here is the previous statement: "${textA}". Now, present your counter-argument.`;
        if (wordLimit) argumentB += ` Keep your response under ${wordLimit} words.`;

        const textB = await generateContent(model2, argumentB);

        console.log(chalk.green(`AI Two (${model2} / ${personality2}):`));
        console.log(textB);
        debateHistory += `AI Two:\n${textB}\n\n`;

        await new Promise(resolve => setTimeout(resolve, 5000));

        argumentA = `The topic is: ${topic}. Your personality is: ${personality1}. Here is the previous statement: "${textB}". Now, present your counter-argument.`;
        if (wordLimit) argumentA += ` Keep your response under ${wordLimit} words.`;
      }

      const { save } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'save',
          message: 'Save debate to a file?',
          default: false,
        },
      ]);

      if (save) {
        const { filename } = await inquirer.prompt([
          {
            type: 'input',
            name: 'filename',
            message: 'Enter filename:',
            default: 'debate.txt',
          },
        ]);

        fs.writeFile(filename, debateHistory, (err) => {
          if (err) {
            console.error(chalk.red("Error saving debate:", err));
          }
          else {
            console.log(chalk.green(`Debate saved to ${filename}`));
          }
          console.log(chalk.green("\nThank you for using the AI Debate Club!"));
          process.exit(0);
        });
      } else {
        console.log(chalk.green("\nThank you for using the AI Debate Club!"));
        process.exit(0);
      }
    }

    run();
}

main();
