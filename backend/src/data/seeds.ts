import type { Survey } from '../types.js'

export const seeds: Survey[] = [
  {
    id: '1',
    title: 'Какую функцию добавить следующей?',
    description: 'Выберите наиболее полезную функцию для платформы',
    options: [
      { id: '1a', text: 'Экспорт результатов', votes: 4 },
      { id: '1b', text: 'Анонимное голосование', votes: 7 },
      { id: '1c', text: 'Новые диаграммы', votes: 3 }
    ]
  },
  {
    id: '2',
    title: 'Как вам новый интерфейс?',
    description: 'Оцените удобство навигации',
    options: [
      { id: '2a', text: 'Удобный', votes: 8 },
      { id: '2b', text: 'Нужно доработать', votes: 2 }
    ]
  }
]
