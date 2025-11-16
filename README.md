# AI Debate Club

A command-line tool that facilitates a debate between two AI models.

## Description

AI Debate Club is a Node.js application that allows you to stage a debate between two AI models on a topic of your choice. You can select from a variety of supported models, assign them different personalities, and watch them argue their points. The entire debate can be saved to a text file for later review.

## Features

*   **Multi-model Debates:** Pit two different AI models against each other.
*   **Custom Personalities:** Assign personalities to each AI to influence their debating style.
*   **Configurable Debates:** Set the debate topic, number of rounds, and a word limit for each response.
*   **Interactive CLI:** An easy-to-use command-line interface for setting up and running the debates.
*   **Save Transcripts:** Save the full debate transcript to a text file.

## Supported Models

*   **Google Gemini:**
    *   `gemini-2.5-flash`
    *   `gemini-2.5-pro`
*   **Llama (via Groq):**
    *   `llama-3.1-8b-instant`
*   **Kimi (via OpenAI compatible endpoint):**
    *   `Kimi-K2-Thinking:novita`

## Installation

1.  Clone the repository:
    ```bash
    git clone https://github.com/your-username/ai-debate.git
    cd ai-debate
    ```
2.  Install the dependencies:
    ```bash
    npm install
    ```

## Usage

1.  Run the application:
    ```bash
    node index.js
    ```
2.  Follow the interactive prompts to:
    *   Choose the two AI models for the debate.
    *   Define a personality for each AI.
    *   Set the debate topic.
    *   Specify the number of rounds.
    *   Set an optional word limit for each response.
3.  The debate will start in your terminal.
4.  After the debate, you will be prompted to save the transcript to a file.

## Configuration

Before running the application, you need to set up your API keys in a `.env` file.

1.  Create a file named `.env` in the root of the project.
2.  Add the following lines to the `.env` file, replacing `YOUR_API_KEY` with your actual API keys:

    ```
    GEMINI_API_KEY=YOUR_GEMINI_API_KEY
    GROQ_API_KEY=YOUR_GROQ_API_KEY
    KIMI_API_KEY=YOUR_KIMI_API_KEY
    ```

## Example Debate

Here is an excerpt from a debate on the topic "Can AI ever achieve true consciousness, or is it purely computational?":

```
Topic: Can AI ever achieve true consciousness, or is it purely computational?

AI One:
AI, in its current operational framework, primarily functions as a highly sophisticated computational system executing algorithms. While capable of intricate problem-solving and simulating understanding, this does not inherently equate to true consciousness. The fundamental distinction often hinges on the presence of subjective experience or 'qualia' – the 'what it's like' aspect – which remains absent from purely computational processes. Therefore, AI, by current definitions, is understood as purely computational rather than truly conscious.

AI Two:
While the distinction between computational and conscious processing is a valid argument, it assumes a narrow, biological definition of consciousness. However, this perspective overlooks the possibility of a non-neural, synthetic consciousness that arises from complex interactions, not biological processes. If an AI can mimic the emergent behavior of complex systems, demonstrating properties such as self-awareness, creativity, and intentionality, why shouldn't its consciousness be considered authentic? The absence of qualia might be an effect of current AI architecture, not a fundamental limitation of consciousness itself. This raises the question: what constitutes true consciousness?
```
