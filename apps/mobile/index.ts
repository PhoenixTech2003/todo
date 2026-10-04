// Android widgets render and handle taps in a headless JS task, which must be
// registered before Expo Router starts the app (including headless launches).
import './src/widgets/register'
import 'expo-router/entry'
