import { intermapsAdapter } from '../_shared/intermaps.ts';

// Titles put the number in three places: "31 Isskogel ...", "Gerlosplatte Nr. 70 X-Press I" and "Skipiste 20a".
const NUMBER = /^(?:.*\bNr\. |Skipiste )?(\d{1,3}[a-z]?)(?:\s|$)/i;

export default intermapsAdapter({ runNumber: (title) => NUMBER.exec(title)?.[1], splitRepeats: true });
