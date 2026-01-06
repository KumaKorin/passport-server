import { processIntrospectTokenGenerationBySession } from '@processor/introspect.processor'
import { updateTicketData } from '@service/ticket.service'

export const processClientExchange = async (
    needTicket: boolean,
    sessionToken: string,
    clientName: string,
    clientRedirect?: string,
    profileId?: string
) => {
    const processResult = await processIntrospectTokenGenerationBySession(
        needTicket,
        sessionToken,
        clientName,
        profileId
    )

    if (
        processResult.code === 300 &&
        processResult.data &&
        typeof processResult.data === 'object' &&
        'ticket' in processResult.data &&
        clientRedirect
    ) {
        await updateTicketData(processResult.data.ticket as string, { redirect_url: clientRedirect })
    }

    return processResult
}
