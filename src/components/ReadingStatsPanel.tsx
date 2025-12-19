import { memo, useMemo, useState, useEffect } from 'react';
import { ReadingStats } from '@/hooks/useReadingStats';
import { useAnalytics, AnalyticsSummary } from '@/hooks/useAnalytics';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Area, AreaChart } from 'recharts';
import { BookOpen, Clock, Library, RotateCcw, TrendingUp, Target, Check, Users, Activity } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';

interface ReadingStatsPanelProps {
  stats: ReadingStats;
  onReset: () => void;
}

const GOAL_STORAGE_KEY = 'clearread-reading-goal';

export const ReadingStatsPanel = memo(function ReadingStatsPanel({ stats, onReset }: ReadingStatsPanelProps) {
  const { getSummary } = useAnalytics();
  const [analyticsSummary, setAnalyticsSummary] = useState<AnalyticsSummary | null>(null);
  
  const [dailyGoal, setDailyGoal] = useState<number | null>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(GOAL_STORAGE_KEY);
      return stored ? parseInt(stored, 10) : null;
    }
    return null;
  });
  const [goalInput, setGoalInput] = useState('500');
  const [showGoalSetup, setShowGoalSetup] = useState(false);

  // Load analytics summary
  useEffect(() => {
    setAnalyticsSummary(getSummary());
  }, [getSummary]);

  // Check if this is first time opening stats (no goal set)
  useEffect(() => {
    if (dailyGoal === null) {
      setShowGoalSetup(true);
    }
  }, [dailyGoal]);

  const handleSetGoal = () => {
    const goal = parseInt(goalInput, 10);
    if (goal > 0) {
      setDailyGoal(goal);
      localStorage.setItem(GOAL_STORAGE_KEY, goal.toString());
      setShowGoalSetup(false);
    }
  };

  const todayStats = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return stats.dailyStats.find(d => d.date === today) || { wordsRead: 0, timeSpentMinutes: 0, wordsAdded: 0 };
  }, [stats.dailyStats]);

  const goalProgress = useMemo(() => {
    if (!dailyGoal) return 0;
    return Math.min(100, (todayStats.wordsRead / dailyGoal) * 100);
  }, [todayStats.wordsRead, dailyGoal]);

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

  // Goal Setup Modal
  if (showGoalSetup) {
    return (
      <div className="space-y-4">
        <div className="text-center py-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-3">
            <Target className="w-6 h-6 text-primary" />
          </div>
          <h3 className="font-semibold text-base mb-1">Set Your Reading Goal</h3>
          <p className="text-xs text-muted-foreground mb-4">
            How many words would you like to read each day?
          </p>
          
          <div className="space-y-3">
            <div className="flex gap-2 justify-center">
              {[200, 500, 1000].map((preset) => (
                <Button
                  key={preset}
                  variant={goalInput === preset.toString() ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setGoalInput(preset.toString())}
                  className="text-xs"
                >
                  {preset}
                </Button>
              ))}
            </div>
            
            <div className="flex items-center gap-2 max-w-[200px] mx-auto">
              <Input
                type="number"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder="Custom"
                className="h-8 text-sm text-center"
                min={1}
              />
              <span className="text-xs text-muted-foreground">words</span>
            </div>
            
            <Button onClick={handleSetGoal} className="w-full max-w-[200px]">
              Set Goal
            </Button>
            
            <button
              onClick={() => setShowGoalSetup(false)}
              className="text-xs text-muted-foreground hover:underline"
            >
              Skip for now
            </button>
          </div>
        </div>
      </div>
    );
  }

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

      {/* Daily Goal Progress */}
      {dailyGoal && (
        <div className="bg-gradient-to-r from-primary/10 to-primary/5 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-primary" />
              <span className="text-xs font-medium">Daily Goal</span>
            </div>
            <button
              onClick={() => setShowGoalSetup(true)}
              className="text-[10px] text-muted-foreground hover:underline"
            >
              Change
            </button>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span>{todayStats.wordsRead.toLocaleString()} / {dailyGoal.toLocaleString()} words</span>
              {goalProgress >= 100 && (
                <span className="flex items-center gap-1 text-green-600 font-medium">
                  <Check className="w-3 h-3" />
                  Complete!
                </span>
              )}
            </div>
            <Progress value={goalProgress} className="h-2" />
            {goalProgress < 100 && (
              <p className="text-[10px] text-muted-foreground">
                {(dailyGoal - todayStats.wordsRead).toLocaleString()} words to go
              </p>
            )}
          </div>
        </div>
      )}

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

      {/* Usage Analytics - Privacy Safe */}
      {analyticsSummary && (
        <>
          <Separator className="my-4" />
          <div className="space-y-3">
            <h4 className="font-medium text-xs flex items-center gap-2 text-muted-foreground">
              <Activity className="w-3 h-3" />
              App Usage (Anonymous)
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-muted/30 rounded-lg p-2.5 text-center">
                <Users className="w-3 h-3 mx-auto mb-1 text-muted-foreground" />
                <p className="text-sm font-semibold">{analyticsSummary.totalSessions}</p>
                <p className="text-[10px] text-muted-foreground">Total Sessions</p>
              </div>
              <div className="bg-muted/30 rounded-lg p-2.5 text-center">
                <Clock className="w-3 h-3 mx-auto mb-1 text-muted-foreground" />
                <p className="text-sm font-semibold">{analyticsSummary.totalTimeMinutes}m</p>
                <p className="text-[10px] text-muted-foreground">Total App Time</p>
              </div>
              <div className="bg-muted/30 rounded-lg p-2.5 text-center">
                <TrendingUp className="w-3 h-3 mx-auto mb-1 text-muted-foreground" />
                <p className="text-sm font-semibold">{analyticsSummary.averageSessionMinutes}m</p>
                <p className="text-[10px] text-muted-foreground">Avg Session</p>
              </div>
              <div className="bg-muted/30 rounded-lg p-2.5 text-center">
                <Target className="w-3 h-3 mx-auto mb-1 text-muted-foreground" />
                <p className="text-sm font-semibold">{analyticsSummary.daysActive}</p>
                <p className="text-[10px] text-muted-foreground">Days Active</p>
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground text-center">
              No personal data collected • Safe for all ages
            </p>
          </div>
        </>
      )}
    </div>
  );
});
