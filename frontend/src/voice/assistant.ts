import { maps, post } from '../plans/api'
import type { ApprovedTask } from '../plans/approvedPlanStorage'
import type { SpeechCapabilities } from './capabilities'

export type Route = 'Plan' | 'Discover' | 'Talk' | 'Saved' | 'Settings'
export type Reply = {
  title: string
  text: string
  href?: string
  link?: string
  route?: Route
  query?: string
  tasks?: ApprovedTask[]
  complete?: string
  translation?: { text: string; language: string }
  retry?: boolean
}
export type Conversation = {
  reference?: string
  pending_category?: string
  pending_destination?: boolean
}
type Understanding = {
  intent:
    | 'nearby'
    | 'place'
    | 'directions'
    | 'plan'
    | 'add'
    | 'complete'
    | 'next'
    | 'saved'
    | 'home'
    | 'translate'
    | 'help'
    | 'settings'
    | 'ambiguous'
  category: string
  destination: string
  reference: string
  city: string
  origin: string
  travel: '' | 'walking' | 'driving' | 'transit'
  location: '' | 'current' | 'explicit'
  content: string
  source: string
  target: string
  date: string
  tasks: ApprovedTask[]
  missing: string
}

function locate(signal: AbortSignal): Promise<GeolocationCoordinates | null> {
  return new Promise((resolve) => {
    if (!window.isSecureContext || !navigator.geolocation || signal.aborted) {
      resolve(null)
      return
    }
    const finish = (coords: GeolocationCoordinates | null) => {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      resolve(coords)
    }
    const cancel = () => finish(null)
    // A device timeout may start only after the browser permission prompt.
    const timer = window.setTimeout(cancel, 7000)
    signal.addEventListener('abort', cancel, { once: true })
    navigator.geolocation.getCurrentPosition(
      (position) => finish(position.coords),
      cancel,
      { timeout: 5000, maximumAge: 30000 },
    )
  })
}

export async function answerRequest(
  text: string,
  context: Conversation,
  options: {
    language: string
    city: string
    home: string
    tasks: ApprovedTask[]
    speech: SpeechCapabilities
    provider: boolean
  },
  signal: AbortSignal,
): Promise<{ reply: Reply; context?: Conversation }> {
  const { language, city, home, tasks, speech, provider } = options
  const request = await post<Understanding>(
    'assistant',
    { text, language, ...context },
    signal,
  )
  const { intent, destination, category, reference, location, travel } = request
  const hindi = language === 'hi-IN'
  const say = (en: string, hi: string) => (hindi ? hi : en)
  const clarify = (en: string, hi: string) => ({
    reply: { title: 'One more detail', text: say(en, hi) },
  })
  switch (intent) {
    case 'nearby':
    case 'place': {
      const item = category || destination
      if (!item)
        return clarify(
          'What kind of place are you looking for?',
          'आप किस तरह की जगह ढूँढ रहे हैं?',
        )
      const anchor = reference || request.city
      const position =
        !anchor && location === 'current' ? await locate(signal) : null
      const area =
        anchor ||
        (!position && (intent === 'nearby' || location === 'current')
          ? city
          : '') ||
        ''
      if (!area && !position && intent === 'nearby') {
        return {
          ...clarify(
            'Which city or landmark should I search near?',
            'किस शहर या जगह के पास खोजूँ?',
          ),
          context: { pending_category: item },
        }
      }
      const query = area
        ? item + (intent === 'nearby' ? ' near ' : ' in ') + area
        : position
          ? item + ' near me'
          : item
      const subject = area
        ? `${item} ${intent === 'nearby' ? 'near' : 'in'} ${area}`
        : position
          ? `${item} near you`
          : item
      const fallback = location === 'current' && !anchor && !position && area
      return {
        reply: {
          title: subject,
          text: say(
            `${fallback ? `Device location is unavailable. Searching near ${area}. ` : ''}Open Google Maps to see ${subject} and get directions.`,
            `${fallback ? `डिवाइस की लोकेशन उपलब्ध नहीं है। ${area} के पास खोज रहे हैं। ` : ''}${item}${area ? ` की खोज ${area} के पास` : ''} देखने और रास्ता पाने के लिए Google Maps खोलें।`,
          ),
          link: `View ${item === 'ATM' ? 'ATMs' : item} on Google Maps`,
          href: maps(query, true),
          route: 'Discover',
          query,
        },
        context: area ? { reference: area } : {},
      }
    }
    case 'home':
    case 'directions': {
      const place = intent === 'home' ? home : destination
      if (!place.trim()) {
        if (intent === 'home')
          return {
            reply: {
              ...clarify(
                'Add your home address in Settings to get directions home.',
                'घर का रास्ता पाने के लिए सेटिंग्स में घर का पता जोड़ें।',
              ).reply,
              route: 'Settings',
            },
          }
        return {
          ...clarify(
            'Where would you like to go? Include the place name or address.',
            'आप कहाँ जाना चाहते हैं? जगह का नाम या पता बताइए।',
          ),
          context: { ...context, pending_destination: true },
        }
      }
      const position =
        !request.origin && location === 'current' ? await locate(signal) : null
      const origin =
        request.origin ||
        (position ? `${position.latitude},${position.longitude}` : '')
      return {
        context: intent === 'home' ? {} : { reference: place },
        reply: {
          title: intent === 'home' ? 'Directions home' : place,
          text: say(
            `${location === 'current' && !origin ? 'Device location is unavailable. Choose your starting point in Maps. ' : ''}Open Google Maps for directions to ${intent === 'home' ? 'your saved home' : place}.`,
            `${intent === 'home' ? 'अपने सहेजे गए घर' : place} का रास्ता देखने के लिए Google Maps खोलें।`,
          ),
          href: maps(place, false, origin, [], travel || undefined),
          link: 'Get Directions',
        },
      }
    }
    case 'plan':
    case 'add': {
      if (!request.tasks.length)
        return clarify(
          'Which errands or appointments should I add?',
          'कौन से काम या मीटिंग जोड़ूँ?',
        )
      return {
        reply: {
          title: 'Itinerary draft',
          text: say(
            'Check the stops, destinations and appointment times before approving your itinerary.',
            'यात्रा योजना मंज़ूर करने से पहले जगहों और समय की जाँच करें।',
          ),
          tasks: request.tasks,
        },
      }
    }
    case 'complete': {
      const target = request.content.toLocaleLowerCase().trim()
      const matches = target
        ? tasks.filter(
            (task) =>
              !task.completed &&
              task.label.toLocaleLowerCase().includes(target),
          )
        : []
      if (matches.length !== 1)
        return clarify(
          'Which task did you complete? Tell me its title or open Plan.',
          'आपने कौन सा काम पूरा किया? उसका नाम बताइए या Plan खोलें।',
        )
      return {
        reply: {
          title: 'Confirm task completion',
          text: say(
            `Mark “${matches[0].label}” complete?`,
            `“${matches[0].label}” को पूरा मानें?`,
          ),
          complete: matches[0].id,
        },
      }
    }
    case 'next': {
      const task = tasks.find((item) => !item.completed)
      const summary =
        task &&
        [task.label, task.destination, task.appointment]
          .filter(Boolean)
          .join(' · ')
      return {
        reply: {
          title: 'Next pending task',
          text:
            summary ||
            say(
              'You have no pending tasks in the current itinerary.',
              'मौजूदा यात्रा योजना में कोई काम बाकी नहीं है।',
            ),
          route: 'Plan',
        },
      }
    }
    case 'translate': {
      if (request.missing)
        return {
          reply: {
            ...clarify(
              'What should I translate, and into which language?',
              'किसका और किस भाषा में अनुवाद करूँ?',
            ).reply,
            route: 'Talk',
          },
        }
      const source = request.source || language
      const target = request.target
      const cloud =
        speech.sarvam &&
        speech.translation.includes(source) &&
        speech.translation.includes(target)
      const legacy =
        provider &&
        [source, target].every((code) => code === 'hi-IN' || code === 'en-IN')
      if (source === target || (!cloud && !legacy))
        return {
          reply: {
            title: 'Translation',
            text:
              source === target
                ? say(
                    'Choose a different target language in Talk.',
                    'Talk में अनुवाद के लिए दूसरी भाषा चुनें।',
                  )
                : say(
                    'Translation for this language pair is currently unavailable. Open Talk for available languages.',
                    'इन भाषाओं के लिए अनुवाद अभी उपलब्ध नहीं है। उपलब्ध भाषाओं के लिए Talk खोलें।',
                  ),
            route: 'Talk',
          },
        }
      try {
        const result = cloud
          ? await post<{ text: string }>(
              'speech/translate',
              { text: request.content, source, target },
              signal,
            )
          : await post<{ text: string }>(
              'translate',
              {
                text: request.content,
                target: target === 'hi-IN' ? 'Hindi' : 'English',
              },
              signal,
            )
        return {
          reply: {
            title: 'Translation',
            text: result.text,
            translation: { text: result.text, language: target },
            route: 'Talk',
          },
        }
      } catch (error) {
        if (signal.aborted) throw error
        return {
          reply: {
            title: 'Translation unavailable',
            text:
              error instanceof Error
                ? error.message
                : 'Try the translation again.',
            route: 'Talk',
            retry: true,
          },
        }
      }
    }
    case 'saved':
      return {
        reply: {
          title: 'Saved workspace',
          text: say(
            'Open Saved to see your locations, routines and approved plans.',
            'अपनी सहेजी गई जगहें, रूटीन और मंज़ूर योजनाएँ Saved में देखें।',
          ),
          route: 'Saved',
        },
      }
    case 'settings':
      return {
        reply: {
          title: 'Settings',
          text: say(
            'Open Settings for your account, preferences and saved locations.',
            'खाते, प्राथमिकताओं और सहेजी गई जगहों के लिए सेटिंग्स खोलें।',
          ),
          route: 'Settings',
        },
      }
    case 'help':
      return {
        reply: {
          title: 'How can I help?',
          text: say(
            'Ask me to find a place, get directions, plan errands or translate a phrase.',
            'जगह खोजने, रास्ता पाने, कामों की योजना बनाने या अनुवाद करने के लिए कहें।',
          ),
        },
      }
    default:
      return clarify(
        'What would you like to do? Try naming a place, an errand or something to translate.',
        'आप क्या करना चाहते हैं? किसी जगह, काम या अनुवाद के लिए वाक्य का नाम बताइए।',
      )
  }
}
