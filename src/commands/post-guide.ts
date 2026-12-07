import { ActionRowBuilder, ButtonBuilder, EmbedBuilder, channelMention, chatInputApplicationCommandMention, userMention } from '@discordjs/builders';
import { isNullish } from '@sapphire/utilities';
import { envParseString } from '@skyra/env-utilities';
import { Command, RegisterCommand, type TransformedArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, getSupportedLanguageT, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { ButtonStyle, InteractionContextType, MessageFlags } from 'discord-api-types/v10';
import { BrandingColors } from '#lib/common/constants';
import { getRegisteredCommand } from '#lib/utilities/command-permissions';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/post-guide:name', 'commands/post-guide:description')
		.addBooleanOption((option) => applyLocalizedBuilder(option, 'commands/post-guide:optionsHide'))
		.addUserOption((option) => applyLocalizedBuilder(option, 'commands/post-guide:optionsTarget'))
		.setContexts(InteractionContextType.Guild)
)
export class UserCommand extends Command {
	private suggestId: string | null = null;

	public override async chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		const command = chatInputApplicationCommandMention('suggest', (this.suggestId ??= (await getRegisteredCommand('suggest')).id));
		const hide = options.hide ?? isNullish(options.target);

		const settings = await this.container.prisma.guild.findFirst({ where: { id: BigInt(interaction.guildId!) }, select: { channel: true } });
		if (!settings?.channel) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:newNotConfigured');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const t = hide ? getSupportedUserLanguageT(interaction) : getSupportedLanguageT(interaction);
		const content = hide || !options.target ? undefined : userMention(options.target.user.id);
		const description = t('commands/post-guide:message', {
			command,
			channel: channelMention(settings.channel.toString()),
			bot: userMention(envParseString('DISCORD_CLIENT_ID'))
		});
		const embed = new EmbedBuilder().setColor(BrandingColors.Primary).setDescription(description);
		const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
			new ButtonBuilder().setCustomId('suggestions-create').setLabel(t('commands/post-guide:buttonSubmit')).setStyle(ButtonStyle.Primary),
			new ButtonBuilder().setURL('https://discord.gg/6gakFR2').setLabel(t('commands/post-guide:buttonSupport')).setStyle(ButtonStyle.Link)
		);
		return interaction.reply({ content, embeds: [embed.toJSON()], components: [row.toJSON()], flags: hide ? MessageFlags.Ephemeral : undefined });
	}
}

interface Options {
	hide?: boolean;
	target?: TransformedArguments.User;
}
