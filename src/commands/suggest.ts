import { Result } from '@sapphire/result';
import { cutText, isNullishOrEmpty } from '@sapphire/utilities';
import { Command, RegisterCommand, RegisterMessageCommand, type TransformedArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, applyNameLocalizedBuilder, getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { InteractionContextType, MessageFlags, PermissionFlagsBits, type RESTPostAPIChannelMessageJSONBody } from 'discord-api-types/v10';
import { EmptyMentions } from '#lib/common/constants';
import { createSuggestion, getUserData, useEmbedContent, usePlainContent } from '#lib/utilities/suggestion-utilities';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/suggest:name', 'commands/suggest:description') //
		.addStringOption((option) => applyLocalizedBuilder(option, 'commands/suggest:optionsSuggestion').setMaxLength(2048).setRequired(true))
		.addIntegerOption((option) => applyLocalizedBuilder(option, 'commands/suggest:optionsId'))
		.setContexts(InteractionContextType.Guild)
)
export class UserCommand extends Command {
	public override chatInputRun(interaction: Command.ChatInputInteraction, options: Options) {
		return options.id === undefined
			? createSuggestion(interaction, getUserData(interaction.user), options.suggestion)
			: this.handleEdit(interaction, options.id, options.suggestion);
	}

	@RegisterMessageCommand((builder) =>
		applyNameLocalizedBuilder(builder, 'commands/suggest:postAsSuggestionName')
			.setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
			.setContexts(InteractionContextType.Guild)
	)
	public messageContextRun(interaction: Command.MessageInteraction, options: TransformedArguments.Message) {
		const input = options.message.content;
		if (isNullishOrEmpty(input)) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:rePostNoContent');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		return createSuggestion(interaction, getUserData(options.message.author), cutText(input, 2048));
	}

	private async handleEdit(interaction: Command.ChatInputInteraction, id: number, rawInput: string) {
		const guildId = BigInt(interaction.guild_id!);
		const suggestion = await this.container.prisma.suggestion.findUnique({
			where: { id_guildId: { id, guildId } }
		});

		// If the suggestion does not exist, return early:
		if (suggestion === null) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifyDoesNotExist');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		// If the suggestion was made by a different author, return early:
		const userId = BigInt(interaction.user.id);
		if (suggestion.authorId !== userId) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifyMismatchingAuthor');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		// If the suggestion was archived, return early:
		if (suggestion.archivedAt !== null) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifyArchived');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		// If the suggestion was already replied to, its contents become immutable to avoid changing the contents after
		// a decision. As such, return early:
		if (suggestion.repliedAt !== null) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifyReplied');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		// Get the guild settings to get the channel:
		const settings = await this.container.prisma.guild.findUnique({
			where: { id: guildId },
			select: { channel: true }
		});

		// If the settings were deleted or the channel not configured, everything becomes readonly. As such, return early:
		if (!settings?.channel) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:newNotConfigured');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const deferred = await interaction.defer({ flags: MessageFlags.Ephemeral });
		if (deferred.isErr()) return deferred;

		const response = deferred.unwrap();

		const result = await Result.fromAsync(this.container.api.channels.getMessage(settings.channel.toString(), suggestion.messageId.toString()));
		if (result.isErr()) {
			await this.container.prisma.suggestion.update({
				where: { id_guildId: suggestion },
				data: { archivedAt: new Date() }
			});

			const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifyMessageDeleted');
			return response.update({ content });
		}

		const message = result.unwrap();
		let data: RESTPostAPIChannelMessageJSONBody;
		if (message.embeds.length) {
			const description = await useEmbedContent(rawInput, guildId, settings.channel);
			data = { embeds: [{ ...message.embeds[0], description }] };
		} else {
			const content = message.content.slice(0, message.content.indexOf('\n')) + usePlainContent(rawInput);
			data = { content, allowed_mentions: EmptyMentions };
		}
		await this.container.api.channels.editMessage(message.channel_id, message.id, data);

		const content = getSupportedUserLanguageT(interaction)('commands/suggest:modifySuccess', { id });
		return response.update({ content });
	}
}

interface Options {
	suggestion: string;
	id?: number;
}
