import { memo, useMemo } from 'react';
import { ReadingStats } from '@/hooks/useReadingStats';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Area, AreaChart } from 'recharts';
import { BookOpen, Clock, Library, RotateCcw, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ReadingStatsPanelProps {
  stats: ReadingStats;
  onReset: () => void;
}

export const ReadingStatsPanel = memo(function ReadingStatsPanel({ stats, onReset }: ReadingStatsPanelProps) {
  const chartData = useMemo(() => {
    const last7Days = stats.dailyStats.slice(-7);
    return last7Days.map(day => ({
      date: new Date(day.date).toLocaleDateString('en', { weekday: 'short' }),
      words: day.wordsRead,
      time: day.timeSpentMinutes,
      vocab: day.wordsAdded,
    }));
  }, [stats.dailyStats]);

  const formatTime = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <TrendingUp className="w-4 h-4" />
          Reading Statistics
        </h3>
        <Button variant="ghost" size="sm" onClick={onReset} className="h-6 px-2 text-xs">
          <RotateCcw className="w-3 h-3 mr-1" />
          Reset
        </Button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-primary/10 rounded-lg p-2.5 text-center">
          <BookOpen className="w-4 h-4 mx-auto mb-1 text-primary" />
          <p className="text-lg font-bold text-primary">{stats.totalWordsRead.toLocaleString()}</p>
          <p className="text-[10px] text-muted-foreground">Words Read</p>
        </div>
        <div className="bg-accent/10 rounded-lg p-2.5 text-center">
          <Clock className="w-4 h-4 mx-auto mb-1 text-accent" />
          <p className="text-lg font-bold text-accent">{formatTime(stats.totalTimeMinutes)}</p>
          <p className="text-[10px] text-muted-foreground">Time Spent</p>
        </div>
        <div className="bg-green-500/10 rounded-lg p-2.5 text-center">
          <Library className="w-4 h-4 mx-auto mb-1 text-green-600" />
          <p className="text-lg font-bold text-green-600">{stats.totalWordsAdded}</p>
          <p className="text-[10px] text-muted-foreground">Vocabulary</p>
        </div>
      </div>

      {/* Charts */}
      {chartData.length > 0 && (
        <div className="space-y-4">
          {/* Words read chart */}
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-xs font-medium mb-2">Words Read (7 days)</p>
            <div className="h-24">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="wordGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis 
                    dataKey="date" 
                    tick={{ fontSize: 10 }} 
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{ 
                      fontSize: 11, 
                      borderRadius: 8,
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))'
                    }}
                    labelStyle={{ fontWeight: 600 }}
                  />
                  <Area 
                    type="monotone" 
                    dataKey="words" 
                    stroke="hsl(var(--primary))" 
                    fill="url(#wordGradient)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Time spent chart */}
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-xs font-medium mb-2">Time Spent (minutes)</p>
            <div className="h-24">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis 
                    dataKey="date" 
                    tick={{ fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{ 
                      fontSize: 11, 
                      borderRadius: 8,
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))'
                    }}
                    formatter={(value: number) => [`${value} min`, 'Time']}
                  />
                  <Bar 
                    dataKey="time" 
                    fill="hsl(var(--accent))" 
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Vocabulary growth */}
          <div className="bg-muted/30 rounded-lg p-3">
            <p className="text-xs font-medium mb-2">Vocabulary Growth</p>
            <div className="h-24">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <XAxis 
                    dataKey="date" 
                    tick={{ fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{ 
                      fontSize: 11, 
                      borderRadius: 8,
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))'
                    }}
                    formatter={(value: number) => [`${value} words`, 'Added']}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="vocab" 
                    stroke="#22c55e"
                    strokeWidth={2}
                    dot={{ fill: '#22c55e', r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {chartData.length === 0 && (
        <div className="text-center py-6 text-muted-foreground text-xs">
          <p>Start reading to see your statistics!</p>
        </div>
      )}
    </div>
  );
});
