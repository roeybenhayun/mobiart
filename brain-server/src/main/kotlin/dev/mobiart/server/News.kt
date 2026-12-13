package dev.mobiart.server

import dev.mobiart.core.Headline
import org.w3c.dom.Element
import java.io.ByteArrayInputStream
import javax.xml.XMLConstants
import javax.xml.parsers.DocumentBuilderFactory

/**
 * Headlines from Google News' public RSS, one feed per (topic, country edition). The edition's
 * country is what the scene shows as the headline's flag.
 */
object News {
    /** Our topic names → Google News sections. "politics" maps to the national-news section. */
    val SECTIONS = mapOf(
        "world" to "WORLD", "politics" to "NATION", "business" to "BUSINESS", "technology" to "TECHNOLOGY",
        "science" to "SCIENCE", "sports" to "SPORTS", "health" to "HEALTH", "entertainment" to "ENTERTAINMENT",
    )
    const val PER_FEED = 6

    fun fetch(topic: String, country: String): List<Headline> {
        val section = SECTIONS[topic] ?: return emptyList()
        val c = country.uppercase()
        val url = "https://news.google.com/rss/headlines/section/topic/$section?hl=en-$c&gl=$c&ceid=$c:en"
        return parse(Http.bytes(url), topic, c)
    }

    /** RSS items → headlines. "Title - Source" titles are split; the XML parser refuses DTDs (no XXE). */
    fun parse(xml: ByteArray, topic: String, country: String): List<Headline> {
        // RSS never needs a DTD; refusing one up front blocks XXE on every parser, including Android's,
        // which rejects the Xerces-specific features below (hence runCatching).
        check(!String(xml, Charsets.UTF_8).contains("<!DOCTYPE", ignoreCase = true)) { "RSS with a DTD refused" }
        val dbf = DocumentBuilderFactory.newInstance().apply {
            runCatching { setFeature("http://apache.org/xml/features/disallow-doctype-decl", true) }
            runCatching { setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true) }
            isExpandEntityReferences = false
        }
        val doc = dbf.newDocumentBuilder().parse(ByteArrayInputStream(xml))
        val items = doc.getElementsByTagName("item")
        return (0 until items.length).mapNotNull { i ->
            val item = items.item(i) as Element
            val raw = item.text("title")?.trim() ?: return@mapNotNull null
            val source = item.text("source")?.trim()
            val title = if (source != null && raw.endsWith(" - $source")) raw.removeSuffix(" - $source") else raw.substringBeforeLast(" - ")
            Headline(title = title.trim(), source = source ?: raw.substringAfterLast(" - ", ""), topic = topic, country = country)
        }.take(PER_FEED)
    }

    private fun Element.text(tag: String) = getElementsByTagName(tag).item(0)?.textContent

    /**
     * Interleaves feeds so consecutive headlines differ in topic and country: rank 0 of every feed,
     * then rank 1, … with feeds ordered (t, (t + q) mod C). Near-duplicate stories (the same wire
     * story in several editions) are kept once.
     */
    fun pool(feeds: Map<Pair<String, String>, List<Headline>>, topics: List<String>, countries: List<String>, gentle: Boolean): List<Headline> {
        if (topics.isEmpty() || countries.isEmpty()) return emptyList()
        val order = (0 until topics.size * countries.size).map { i ->
            val t = i % topics.size
            val q = i / topics.size
            topics[t] to countries[(t + q) % countries.size]
        }
        val seen = HashSet<String>()
        val out = mutableListOf<Headline>()
        for (rank in 0 until PER_FEED) {
            for (key in order) {
                val h = feeds[key]?.getOrNull(rank) ?: continue
                if (gentle && !Gentle.ok(h.title)) continue
                if (seen.add(h.title.lowercase().filter(Char::isLetterOrDigit).take(40))) out += h
            }
        }
        return out
    }
}
