require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const express = require('express');

const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const DISCORD_CLIENT_ID = process.env.DISCORD_CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const API_SECRET = process.env.API_SECRET;

let pendingCommands = [];
let serverStats = { players: 0, lastUpdate: null };

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const commands = [
    new SlashCommandBuilder()
        .setName('ban')
        .setDescription('Ban a player from the Roblox game')
        .addStringOption(option =>
            option.setName('userid')
                .setDescription('Roblox User ID to ban')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('reason')
                .setDescription('Reason for the ban')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('duration')
                .setDescription('Ban duration (e.g., "1h", "7d", "Perm")')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Unban a player from the Roblox game')
        .addStringOption(option =>
            option.setName('userid')
                .setDescription('Roblox User ID to unban')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('kick')
        .setDescription('Kick a player from the Roblox game')
        .addStringOption(option =>
            option.setName('userid')
                .setDescription('Roblox User ID to kick')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('reason')
                .setDescription('Reason for the kick')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('announce')
        .setDescription('Send an announcement to all players in-game')
        .addStringOption(option =>
            option.setName('message')
                .setDescription('Message to announce')
                .setRequired(true)),

    new SlashCommandBuilder()
        .setName('shutdown')
        .setDescription('Shutdown all Roblox game servers')
        .addStringOption(option =>
            option.setName('reason')
                .setDescription('Reason for shutdown')
                .setRequired(false)),

    new SlashCommandBuilder()
        .setName('serverstats')
        .setDescription('Get current server statistics')
];

client.once('ready', async () => {
    console.log(`Bot logged in as ${client.user.tag}`);
    const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
    try {
        await rest.put(
            Routes.applicationGuildCommands(DISCORD_CLIENT_ID, GUILD_ID),
            { body: commands.map(cmd => cmd.toJSON()) }
        );
        console.log('Slash commands registered');
    } catch (error) {
        console.error('Error registering commands:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName, options } = interaction;
    const embed = new EmbedBuilder()
        .setTimestamp()
        .setFooter({ text: 'Roblox Admin Bot' });

    try {
        switch (commandName) {
            case 'ban': {
                const userId = options.getString('userid');
                const reason = options.getString('reason');
                const duration = options.getString('duration');

                pendingCommands.push({
                    id: Date.now().toString(),
                    type: 'ban',
                    userId: userId,
                    reason: reason,
                    duration: duration,
                    executedBy: interaction.user.tag,
                    timestamp: new Date().toISOString()
                });

                embed.setColor(0xFF0000)
                    .setTitle('🔨 Ban Queued')
                    .addFields(
                        { name: 'User ID', value: userId, inline: true },
                        { name: 'Duration', value: duration, inline: true },
                        { name: 'Reason', value: reason }
                    );
                break;
            }

            case 'unban': {
                const userId = options.getString('userid');

                pendingCommands.push({
                    id: Date.now().toString(),
                    type: 'unban',
                    userId: userId,
                    executedBy: interaction.user.tag,
                    timestamp: new Date().toISOString()
                });

                embed.setColor(0x00FF00)
                    .setTitle('✅ Unban Queued')
                    .addFields(
                        { name: 'User ID', value: userId, inline: true }
                    );
                break;
            }

            case 'kick': {
                const userId = options.getString('userid');
                const reason = options.getString('reason');

                pendingCommands.push({
                    id: Date.now().toString(),
                    type: 'kick',
                    userId: userId,
                    reason: reason,
                    executedBy: interaction.user.tag,
                    timestamp: new Date().toISOString()
                });

                embed.setColor(0xFFA500)
                    .setTitle('👢 Kick Queued')
                    .addFields(
                        { name: 'User ID', value: userId, inline: true },
                        { name: 'Reason', value: reason }
                    );
                break;
            }

            case 'announce': {
                const message = options.getString('message');

                pendingCommands.push({
                    id: Date.now().toString(),
                    type: 'announce',
                    message: message,
                    executedBy: interaction.user.tag,
                    timestamp: new Date().toISOString()
                });

                embed.setColor(0x0099FF)
                    .setTitle('📢 Announcement Queued')
                    .addFields(
                        { name: 'Message', value: message }
                    );
                break;
            }

            case 'shutdown': {
                const reason = options.getString('reason') || 'Server maintenance';

                pendingCommands.push({
                    id: Date.now().toString(),
                    type: 'shutdown',
                    reason: reason,
                    executedBy: interaction.user.tag,
                    timestamp: new Date().toISOString()
                });

                embed.setColor(0x800000)
                    .setTitle('🛑 Shutdown Queued')
                    .addFields(
                        { name: 'Reason', value: reason }
                    );
                break;
            }

            case 'serverstats': {
                const lastUpdate = serverStats.lastUpdate
                    ? new Date(serverStats.lastUpdate).toLocaleString()
                    : 'Never';

                embed.setColor(0x9B59B6)
                    .setTitle('📊 Server Statistics')
                    .addFields(
                        { name: 'Players Online', value: serverStats.players.toString(), inline: true },
                        { name: 'Last Update', value: lastUpdate, inline: true }
                    );
                break;
            }
        }

        await interaction.reply({ embeds: [embed] });

    } catch (error) {
        console.error('Error handling command:', error);
        await interaction.reply({
            content: 'An error occurred while processing the command.',
            ephemeral: true
        });
    }
});

const app = express();
app.use(express.json());

const checkSecret = (req, res, next) => {
    const secret = req.headers['x-api-secret'] || req.query.secret;
    if (secret !== API_SECRET) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
};

app.get('/pending-commands', checkSecret, (req, res) => {
    const commands = [...pendingCommands];
    res.json({ commands: commands });
});

app.post('/confirm', checkSecret, (req, res) => {
    const { commandId } = req.body;
    pendingCommands = pendingCommands.filter(cmd => cmd.id !== commandId);
    res.json({ success: true });
});

app.post('/stats', checkSecret, (req, res) => {
    const { players } = req.body;
    serverStats = {
        players: players || 0,
        lastUpdate: new Date().toISOString()
    };
    res.json({ success: true });
});

app.get('/', (req, res) => {
    res.send('Roblox Admin Bot is running');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`API server running on port ${PORT}`);
});

client.login(DISCORD_TOKEN);
