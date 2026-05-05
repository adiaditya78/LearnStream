import {YoutubeTranscript} from 'youtube-transcript';

function cleanText(raw) {
  return (raw || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]*>/g, "")
    .replace(/\[Music\]/gi, "")
    .replace(/\[Applause\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function fetchTranscriptText(videoId) {
  try {
    const transcriptSegments = await YoutubeTranscript.fetchTranscript(videoId);
    // To Combine all in one big paragraph
    const fullText = transcriptSegments.map(segment => segment.text).join(" ");
    if(!fullText || fullText.length < 20){
      throw new Error("Empty transcript returned!");
    }
    return cleanText(fullText);
  } 
  catch (error) {
    console.error(`Failed to fetch transcript for ${videoId}:`, error.message);
    throw new Error("Could not fetch transcript. The video may not have captions enabled." );
  }
}
export function getTranscriptStats(){
  return{
    status : "running",
    provider : "node-simple"
  }
}
