import { ActionRowBuilder, TextInputBuilder } from '@discordjs/builders';
import { InteractionHandler } from '@skyra/http-framework';
import { getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { MessageFlags, TextInputStyle } from 'discord-api-types/v10';

export class UserHandler extends InteractionHandler {
	public async run(interaction: InteractionHandler.ButtonInteraction) {
		const settings = await this.container.prisma.guild.findFirst({ where: { id: BigInt(interaction.guildId!) }, select: { channel: true } });
		if (!settings?.channel) {
			const content = getSupportedUserLanguageT(interaction)('commands/suggest:newNotConfigured');
			return interaction.reply({ content, flags: MessageFlags.Ephemeral });
		}

		const t = getSupportedUserLanguageT(interaction);
		const row = new ActionRowBuilder<TextInputBuilder>().addComponents(
			new TextInputBuilder()
				.setCustomId('content')
				.setStyle(TextInputStyle.Paragraph)
				.setLabel(t('interaction-handlers/suggestions-create:modalLabel'))
				.setMaxLength(2048)
				.setRequired(true)
		);
		return interaction.showModal({
			custom_id: 'suggestions-create-modal',
			title: t('interaction-handlers/suggestions-create:modalTitle'),
			components: [row.toJSON()]
		});
	}
}
