import { channelMention, inlineCode } from '@discordjs/builders';
import type { Guild } from '@prisma/client';
import { Duration, Time } from '@sapphire/duration';
import { err, ok, Result } from '@sapphire/result';
import { isNullish, isNullishOrZero } from '@sapphire/utilities';
import { Command, RegisterCommand, RegisterSubcommand, type TransformedArguments } from '@skyra/http-framework';
import { applyLocalizedBuilder, createSelectMenuChoiceName, getSupportedUserLanguageT, type LocaleTFunction } from '@skyra/http-framework-i18n';
import { ChannelType, InteractionContextType, MessageFlags, PermissionFlagsBits } from 'discord-api-types/v10';
import { getTextFormat, parse, type SerializedEmoji } from '#lib/utilities/serialized-emoji';

@RegisterCommand((builder) =>
	applyLocalizedBuilder(builder, 'commands/config:name', 'commands/config:description')
		.setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
		.setContexts(InteractionContextType.Guild)
)
export class UserCommand extends Command {
	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/config:edit')
			.addBooleanOption((input) =>
				applyLocalizedBuilder(input, 'commands/config:keyAutoThread', 'commands/config:editOptionsAutoThreadDescription')
			)
			.addBooleanOption((input) => applyLocalizedBuilder(input, 'commands/config:keyButtons', 'commands/config:editOptionsButtonsDescription'))
			.addChannelOption((input) =>
				applyLocalizedBuilder(input, 'commands/config:keyChannel', 'commands/config:editOptionsChannelDescription') //
					.addChannelTypes(ChannelType.GuildText)
			)
			.addBooleanOption((input) => applyLocalizedBuilder(input, 'commands/config:keyCompact', 'commands/config:editOptionsCompactDescription'))
			.addStringOption((input) => applyLocalizedBuilder(input, 'commands/config:keyCooldown', 'commands/config:editOptionsCooldownDescription'))
			.addBooleanOption((input) =>
				applyLocalizedBuilder(input, 'commands/config:keyDisplayUpdateHistory', 'commands/config:editOptionsDisplayUpdateHistoryDescription')
			)
			.addBooleanOption((input) => applyLocalizedBuilder(input, 'commands/config:keyEmbed', 'commands/config:editOptionsEmbedDescription'))
			.addStringOption((input) =>
				applyLocalizedBuilder(input, 'commands/config:keyReactions', 'commands/config:editOptionsReactionsDescription')
			)
			.addBooleanOption((input) =>
				applyLocalizedBuilder(input, 'commands/config:keyRemoveReactions', 'commands/config:editOptionsRemoveReactionsDescription')
			)
	)
	public async runEdit(interaction: Command.ChatInputInteraction, options: EditOptions) {
		const entries: [keyof Guild, Guild[keyof Guild]][] = [];

		// Reactions have an extra validation step, so it will run the first to prevent needless processing:
		if (!isNullish(options.reactions)) {
			const result = this.parseReactionsString(interaction, options.reactions);
			if (result.isErr()) return interaction.reply({ content: result.unwrapErr(), flags: MessageFlags.Ephemeral });

			entries.push(['reactions', result.unwrap()]);
		}
		if (!isNullish(options.cooldown)) {
			const result = this.parseCooldownString(interaction, options.cooldown);
			if (result.isErr()) return interaction.reply({ content: result.unwrapErr(), flags: MessageFlags.Ephemeral });

			entries.push(['cooldown', result.unwrap()]);
		}

		if (!isNullish(options['auto-thread'])) entries.push(['autoThread', options['auto-thread']]);
		if (!isNullish(options.buttons)) entries.push(['buttons', options.buttons]);
		if (!isNullish(options.channel)) entries.push(['channel', BigInt(options.channel.id)]);
		if (!isNullish(options.compact)) entries.push(['compact', options.compact]);
		if (!isNullish(options['display-update-history'])) entries.push(['displayUpdateHistory', options['display-update-history']]);
		if (!isNullish(options.embed)) entries.push(['embed', options.embed]);
		if (!isNullish(options['remove-reactions'])) entries.push(['removeReactions', options['remove-reactions']]);

		return this.updateDatabase(interaction, Object.fromEntries(entries));
	}

	@RegisterSubcommand((builder) =>
		applyLocalizedBuilder(builder, 'commands/config:reset').addStringOption((input) =>
			applyLocalizedBuilder(input, 'commands/config:resetOptionsKey')
				.addChoices(
					createSelectMenuChoiceName('commands/config:resetOptionsKeyChoicesAll', { value: 'all' }),
					createSelectMenuChoiceName('commands/config:keyAutoThread', { value: 'auto-thread' }),
					createSelectMenuChoiceName('commands/config:keyButtons', { value: 'buttons' }),
					createSelectMenuChoiceName('commands/config:keyChannel', { value: 'channel' }),
					createSelectMenuChoiceName('commands/config:keyCompact', { value: 'compact' }),
					createSelectMenuChoiceName('commands/config:keyCooldown', { value: 'cooldown' }),
					createSelectMenuChoiceName('commands/config:keyDisplayUpdateHistory', { value: 'display-update-history' }),
					createSelectMenuChoiceName('commands/config:keyEmbed', { value: 'embed' }),
					createSelectMenuChoiceName('commands/config:keyReactions', { value: 'reactions' }),
					createSelectMenuChoiceName('commands/config:keyRemoveReactions', { value: 'remove-reactions' })
				)
				.setRequired(true)
		)
	)
	public runReset(interaction: Command.ChatInputInteraction, options: ResetOptions) {
		switch (options.key) {
			case 'all': {
				const data: Omit<Required<Guild>, 'id'> = {
					autoThread: false,
					buttons: true,
					channel: null,
					compact: false,
					cooldown: 0,
					displayUpdateHistory: false,
					embed: true,
					reactions: [],
					removeReactions: false
				};
				return this.updateDatabase(interaction, data);
			}
			case 'auto-thread':
				return this.updateDatabase(interaction, { autoThread: false });
			case 'buttons':
				return this.updateDatabase(interaction, { buttons: true });
			case 'channel':
				return this.updateDatabase(interaction, { channel: null });
			case 'compact':
				return this.updateDatabase(interaction, { compact: false });
			case 'cooldown':
				return this.updateDatabase(interaction, { cooldown: 0 });
			case 'display-update-history':
				return this.updateDatabase(interaction, { displayUpdateHistory: false });
			case 'embed':
				return this.updateDatabase(interaction, { embed: true });
			case 'reactions':
				return this.updateDatabase(interaction, { reactions: [] });
			case 'remove-reactions':
				return this.updateDatabase(interaction, { removeReactions: false });
		}
	}

	@RegisterSubcommand((builder) => applyLocalizedBuilder(builder, 'commands/config:view'))
	public async runView(interaction: Command.ChatInputInteraction) {
		const id = BigInt(interaction.guild_id!);
		const settings = await this.container.prisma.guild.findUnique({ where: { id } });

		const content = this.viewGenerateContent(interaction, settings);
		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	private viewGenerateContent(interaction: Command.ChatInputInteraction, settings?: Partial<Guild> | null) {
		settings ??= {};

		const t = getSupportedUserLanguageT(interaction);
		const bool = [inlineCode(t('shared:disabled')), inlineCode(t('shared:enabled'))];

		const channel = settings.channel ? channelMention(settings.channel.toString()) : inlineCode(t('shared:unset'));
		const autoThread = bool[Number(settings.autoThread ?? false)];
		const buttons = bool[Number(settings.buttons ?? true)];
		const compact = bool[Number(settings.compact ?? false)];
		const cooldown = inlineCode(this.getCooldownContent(t, settings.cooldown ?? 0));
		const displayUpdateHistory = bool[Number(settings.displayUpdateHistory ?? false)];
		const embed = bool[Number(settings.embed ?? true)];
		const reactions = settings.reactions?.length
			? settings.reactions.map((reaction) => getTextFormat(reaction as SerializedEmoji)).join(' ')
			: inlineCode(t('shared:none'));

		return t('commands/config:viewContent', {
			channel,
			autoThread,
			buttons,
			compact,
			cooldown,
			displayUpdateHistory,
			embed,
			reactions
		});
	}

	private getCooldownContent(t: LocaleTFunction, cooldown: number) {
		if (isNullishOrZero(cooldown)) return t('shared:none');

		const list = [] as string[];
		for (const [ms, unit] of UserCommand.CooldownUnits) {
			if (cooldown < ms) continue;

			list.push(new Intl.NumberFormat(t.lng, { unit, style: 'unit', unitDisplay: 'long' }).format(Math.floor(cooldown / ms)));
			cooldown %= ms;
		}

		return new Intl.ListFormat(t.lng, { type: 'conjunction' }).format(list);
	}

	private async updateDatabase(interaction: Command.ChatInputInteraction, data: Partial<Guild>) {
		const id = BigInt(interaction.guild_id!);
		const result = await Result.fromAsync(
			this.container.prisma.guild.upsert({ where: { id }, create: { id, ...data }, update: data, select: null })
		);

		const content = result.match({
			ok: () => getSupportedUserLanguageT(interaction)('commands/config:editSuccess'),
			err: (error) => {
				this.container.logger.error(error);
				return getSupportedUserLanguageT(interaction)('commands/config:editFailure');
			}
		});

		return interaction.reply({ content, flags: MessageFlags.Ephemeral });
	}

	private parseReactionsString(interaction: Command.ChatInputInteraction, input: string) {
		const reactions = input.split(UserCommand.CooldownSeparator);
		if (reactions.length > 3) {
			return Result.err(getSupportedUserLanguageT(interaction)('commands/config:editReactionsInvalidAmount'));
		}

		const entries: string[] = [];
		for (const reaction of reactions) {
			const parsed = parse(reaction);
			if (parsed === null) {
				return err(getSupportedUserLanguageT(interaction)('commands/config:editReactionsInvalidEmoji', { value: reaction }));
			}

			entries.push(parsed);
		}

		return ok(entries);
	}

	private parseCooldownString(interaction: Command.ChatInputInteraction, input: string) {
		const { offset } = new Duration(input);
		if (!Number.isInteger(offset)) {
			return err(getSupportedUserLanguageT(interaction)('commands/config:editCooldownInvalidDuration', { value: input }));
		}
		if (offset < Time.Second) return err(getSupportedUserLanguageT(interaction)('commands/config:editCooldownDurationTooShort'));
		if (offset > Time.Hour * 6) return err(getSupportedUserLanguageT(interaction)('commands/config:editCooldownDurationTooLong'));

		return ok(offset);
	}

	private static readonly CooldownUnits = [
		[Time.Hour, 'hour'],
		[Time.Minute, 'minute'],
		[Time.Second, 'second']
	] as const satisfies readonly (readonly [Time, string])[];

	private static readonly CooldownSeparator = /\s+/;
}

interface EditOptions {
	channel?: TransformedArguments.Channel;
	'auto-thread'?: boolean;
	buttons?: boolean;
	compact?: boolean;
	cooldown?: string;
	'display-update-history'?: boolean;
	embed?: boolean;
	reactions?: string;
	'remove-reactions'?: boolean;
}

interface ResetOptions {
	key: 'all' | keyof EditOptions;
}
