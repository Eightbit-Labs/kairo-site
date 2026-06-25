const { buildContext, initialize, recordInteraction, recordRepoFile } = require('./hermes-memory');

function createHermesAgent(options) {
  const botName = options.botName;
  const persona = options.persona || `You are ${botName}, a Hermes-style agent.`;
  const extraInstructions = options.extraInstructions || '';

  if (!botName) {
    throw new Error('botName is required');
  }

  async function start() {
    await initialize();
  }

  function buildSystemPrompt(memoryContext, promptOverride = '') {
    const sections = [persona.trim(), extraInstructions.trim()];
    if (memoryContext) {
      sections.push(`Memory context:\n${memoryContext.trim()}`);
    }
    if (promptOverride) {
      sections.push(promptOverride.trim());
    }
    return sections.filter(Boolean).join('\n\n');
  }

  async function getContext(input = {}) {
    return buildContext({
      botName,
      userId: input.userId,
      username: input.username,
      repoName: input.repoName,
      topic: input.topic,
      interactionType: input.interactionType,
      limit: input.limit || 6
    });
  }

  async function rememberInteraction(input = {}) {
    return recordInteraction({
      botName,
      userId: input.userId,
      username: input.username,
      displayName: input.displayName,
      repoName: input.repoName,
      owner: input.owner,
      defaultBranch: input.defaultBranch,
      repoDescription: input.repoDescription,
      filePath: input.filePath,
      interactionType: input.interactionType,
      channelId: input.channelId,
      guildId: input.guildId,
      topic: input.topic,
      content: input.content,
      summary: input.summary,
      note: input.note,
      metadata: input.metadata,
      confidence: input.confidence
    });
  }

  async function rememberRepoFile(input = {}) {
    return recordRepoFile({
      repoName: input.repoName,
      filePath: input.filePath,
      content: input.content,
      botName,
      userId: input.userId
    });
  }

  return {
    botName,
    start,
    getContext,
    buildSystemPrompt,
    rememberInteraction,
    rememberRepoFile
  };
}

module.exports = { createHermesAgent };
