import { hyperlink, inlineCode } from '@discordjs/builders';
import { Result } from '@sapphire/result';
import { InteractionHandler } from '@skyra/http-framework';
import { getSupportedUserLanguageT } from '@skyra/http-framework-i18n';
import { MessageFlags } from 'discord-api-types/v10';
import type { Get, Id, Values } from '#lib/utilities/id-creator';
import { getModalTextInputValue } from '#lib/utilities/interactions';
import { url } from '#lib/utilities/message';
import { useMessageUpdate } from '#lib/utilities/suggestion-utilities';

type IdParserResult = Values<Get<Id.SuggestionsModal>>;

export class Handler extends InteractionHandler {
	public async run(interaction: InteractionHandler.ModalInteraction, [action, idString]: IdParserResult) {
		const body = await useMessageUpdate(interaction, interaction.message!, action, getModalTextInputValue(interaction));
		const updated = await interaction.update(body);
		if (updated.isErr()) return updated;

		const guildId = BigInt(interaction.guild_id!);
		const result = await Result.fromAsync(
			this.container.prisma.suggestion.update({
				where: { id_guildId: { guildId, id: Number(idString) } },
				data: { repliedAt: new Date() },
				select: null
			})
		);

		const id = hyperlink(inlineCode(`#${idString}`), url(guildId, interaction.message!.channel_id, interaction.message!.id));
		const content = getSupportedUserLanguageT(interaction)(
			result.isOk() ? 'interaction-handlers/suggestions-modals:updateSuccess' : 'interaction-handlers/suggestions-modals:updateFailure',
			{ id }
		);

		return interaction.followup({ content, flags: MessageFlags.Ephemeral });
	}
}
